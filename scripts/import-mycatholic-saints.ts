import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getPortraitStoragePaths, toPortraitThumbPath } from '@/lib/saints/format';
import {
  detectAntiBotChallenge,
  parseImportFileRecords,
  parseLiturgicalIndexHtml,
  parseSaintPageHtml,
  type ParsedMyCatholicSaint,
} from '@/lib/saints/mycatholic-parser';
import {
  CURATED_SAINT_NOVENAS,
  CURATED_SAINT_PRAYERS,
  mergeCuratedSaintPrayers,
} from '@/lib/saints/novena-seed-data';
import { SaintDraftSchema, SaintPublishSchema } from '@/lib/saints/schemas';
import {
  MAX_PORTRAIT_UPLOAD_BYTES,
  PORTRAIT_PATH_PATTERN,
  detectSupportedImageFormat,
  normalizePortraitBuffer,
} from '@/lib/saints/tint';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const INDEX_URL = 'https://mycatholic.life/saints/saints-of-the-liturgical-year/';
const DEFAULT_DELAY_MS = 750;
const DEFAULT_TINT_PRIMARY = '#0a2a59';
const DEFAULT_TINT_SECONDARY = '#1c4478';
const USER_AGENT = 'SaintlyLiturgicalImporter/1.0 (+https://saintly.app; personal devotional catalog)';

interface CliOptions {
  dryRun: boolean;
  month: number | null;
  limit: number | null;
  status: 'published' | 'draft';
  fromFile: string | null;
  delayMs: number;
  help: boolean;
}

class AntiBotBlockedError extends Error {
  constructor(
    public readonly url: string,
    public readonly status: number,
    public readonly reason: string,
  ) {
    super(`Blocked by anti-bot/rate-limit gate at ${url} (HTTP ${status}): ${reason}`);
    this.name = 'AntiBotBlockedError';
  }
}

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function parseCliArgs(argv: readonly string[]): CliOptions {
  const options: CliOptions = {
    dryRun: false,
    month: null,
    limit: null,
    status: 'published',
    fromFile: null,
    delayMs: DEFAULT_DELAY_MS,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg.startsWith('--month=')) {
      const value = Number.parseInt(arg.slice('--month='.length), 10);
      if (!Number.isInteger(value) || value < 1 || value > 12) {
        throw new Error(`Invalid --month value "${arg}". Expected an integer from 1 to 12.`);
      }
      options.month = value;
    } else if (arg.startsWith('--limit=')) {
      const value = Number.parseInt(arg.slice('--limit='.length), 10);
      if (!Number.isInteger(value) || value < 1) {
        throw new Error(`Invalid --limit value "${arg}". Expected a positive integer.`);
      }
      options.limit = value;
    } else if (arg.startsWith('--status=')) {
      const value = arg.slice('--status='.length).trim();
      if (value !== 'published' && value !== 'draft') {
        throw new Error(`Invalid --status value "${value}". Expected "published" or "draft".`);
      }
      options.status = value;
    } else if (arg.startsWith('--from-file=')) {
      const value = arg.slice('--from-file='.length).trim();
      if (!value) {
        throw new Error('--from-file requires a JSON file path.');
      }
      options.fromFile = value;
    } else if (arg.startsWith('--delay-ms=')) {
      const value = Number.parseInt(arg.slice('--delay-ms='.length), 10);
      if (!Number.isInteger(value) || value < 0) {
        throw new Error(`Invalid --delay-ms value "${arg}". Expected a non-negative integer.`);
      }
      options.delayMs = value;
    } else {
      throw new Error(`Unknown CLI argument: ${arg}. Pass --help for usage.`);
    }
  }

  return options;
}

function printUsage(): void {
  console.log(`SAINTLY — Local Liturgical-Year Saints Importer

Usage:
  npx tsx scripts/import-mycatholic-saints.ts [options]

Options:
  --dry-run                Parse and validate without writing to Supabase or Storage
  --month=<1..12>          Import only saints with a feast day in the given month
  --limit=<N>              Stop after processing N saints
  --status=published|draft Target status for imported saints (default: published)
  --from-file=<path.json>  Import saints from a local JSON file instead of live HTTP
  --delay-ms=<ms>          Delay between live HTTP requests (default: 750)
  --help, -h               Show this help message
`);
}

async function pause(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchHtmlPolitely(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });

  const html = await response.text();
  const antiBot = detectAntiBotChallenge(response.status, html);
  if (antiBot.blocked) {
    throw new AntiBotBlockedError(url, response.status, antiBot.reason ?? 'Anti-bot gate encountered.');
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} fetching ${url}`);
  }

  return html;
}

async function downloadAndNormalizePortrait(
  portraitUrl: string,
): Promise<{
  jpegBuffer: Buffer;
  thumbBuffer: Buffer;
  portraitPath: string;
  tintPrimary: string;
  tintSecondary: string;
} | null> {
  try {
    const response = await fetch(portraitUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      console.warn(`  [portrait] HTTP ${response.status} downloading ${portraitUrl}; using monogram fallback.`);
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_PORTRAIT_UPLOAD_BYTES) {
      console.warn(`  [portrait] Skipping oversized or empty image (${arrayBuffer.byteLength} bytes); using monogram fallback.`);
      return null;
    }

    const bytes = new Uint8Array(arrayBuffer);
    const detectedFormat = detectSupportedImageFormat(bytes);
    if (!detectedFormat) {
      console.warn(`  [portrait] Unsupported image format at ${portraitUrl}; using monogram fallback.`);
      return null;
    }

    const normalized = await normalizePortraitBuffer(Buffer.from(arrayBuffer));
    const portraitPath = `${crypto.randomUUID()}.jpg`;

    return {
      jpegBuffer: normalized.jpegBuffer,
      thumbBuffer: normalized.thumbBuffer,
      portraitPath,
      tintPrimary: normalized.tintPrimary,
      tintSecondary: normalized.tintSecondary,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`  [portrait] Failed processing ${portraitUrl} (${message}); using monogram fallback.`);
    return null;
  }
}

async function loadSaintsToImport(options: CliOptions): Promise<ParsedMyCatholicSaint[]> {
  if (options.fromFile) {
    const resolvedPath = path.resolve(process.cwd(), options.fromFile);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Import JSON file not found: ${resolvedPath}`);
    }
    const rawText = fs.readFileSync(resolvedPath, 'utf8');
    const parsedJson: unknown = JSON.parse(rawText);
    let records = parseImportFileRecords(parsedJson);

    if (options.month !== null) {
      records = records.filter((record) => record.feastMonth === options.month);
    }
    if (options.limit !== null) {
      records = records.slice(0, options.limit);
    }
    return records;
  }

  console.log(`Fetching liturgical index: ${INDEX_URL}`);
  const indexHtml = await fetchHtmlPolitely(INDEX_URL);
  let entries = parseLiturgicalIndexHtml(indexHtml, INDEX_URL);
  console.log(`Found ${entries.length} liturgical calendar entries.`);

  if (options.month !== null) {
    entries = entries.filter((entry) => entry.month === options.month);
    console.log(`Filtered to ${entries.length} entries for month ${options.month}.`);
  }
  if (options.limit !== null) {
    entries = entries.slice(0, options.limit);
    console.log(`Capped to ${entries.length} entries (--limit=${options.limit}).`);
  }

  const parsedSaints: ParsedMyCatholicSaint[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (i > 0) {
      await pause(options.delayMs);
    }

    try {
      const pageHtml = await fetchHtmlPolitely(entry.url);
      const parsed = parseSaintPageHtml(pageHtml, {
        url: entry.url,
        month: entry.month,
        day: entry.day,
        title: entry.title,
      });
      parsedSaints.push(parsed);
    } catch (err) {
      if (err instanceof AntiBotBlockedError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`Skipping ${entry.url}: ${message}`);
    }
  }

  return parsedSaints;
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    return;
  }

  const root = process.cwd();
  loadEnvFile(path.join(root, '.env.local'));
  loadEnvFile(path.join(root, '.env'));

  let saints: ParsedMyCatholicSaint[];
  try {
    saints = await loadSaintsToImport(options);
  } catch (err) {
    if (err instanceof AntiBotBlockedError) {
      console.error(`\n[STOPPED] ${err.message}`);
      console.error(
        'SAINTLY never bypasses CAPTCHA or anti-bot gates. Try again later with a higher --delay-ms or use --from-file=<path.json> with a local JSON file.',
      );
      process.exit(1);
    }
    throw err;
  }

  if (saints.length === 0) {
    console.log('No saints matched the provided filters.');
    return;
  }

  const admin = options.dryRun ? null : createAdminSupabaseClient();
  const nowIso = new Date().toISOString();

  let importedCount = 0;
  let draftFallbackCount = 0;
  let skippedCount = 0;
  let novenaCount = 0;
  let uploadedPortraits = 0;

  for (const saint of saints) {
    const basePrayers = saint.closingPrayer ? [saint.closingPrayer] : [];
    const mergedPrayers = mergeCuratedSaintPrayers(
      basePrayers,
      CURATED_SAINT_PRAYERS[saint.slug],
    );
    const curatedNovena = CURATED_SAINT_NOVENAS[saint.slug] ?? null;

    const basePayload = {
      slug: saint.slug,
      name: saint.name,
      subtitle: saint.subtitle,
      feastMonth: saint.feastMonth,
      feastDay: saint.feastDay,
      rank: saint.rank,
      lived: saint.lived,
      patronOf: saint.patronOf,
      honours: saint.honours,
      teaser: saint.teaser,
      background: saint.background,
      life: saint.life,
      messageQuote: saint.messageQuote,
      messageSource: saint.messageSource,
      messageText: null,
      portraitPath: null,
      portraitAlt: `Portrait of ${saint.name}`,
      portraitCredit: null,
      portraitPosX: 50,
      portraitPosY: 20,
      tintPrimary: DEFAULT_TINT_PRIMARY,
      tintSecondary: DEFAULT_TINT_SECONDARY,
      sourceUrl: saint.sourceUrl,
      prayers: mergedPrayers,
      novena: curatedNovena,
    };

    let targetStatus: 'published' | 'draft' = options.status;
    let validatedData =
      targetStatus === 'published'
        ? SaintPublishSchema.safeParse({ ...basePayload, status: 'published' })
        : SaintDraftSchema.safeParse({ ...basePayload, status: 'draft' });

    if (!validatedData.success && targetStatus === 'published') {
      const draftAttempt = SaintDraftSchema.safeParse({ ...basePayload, status: 'draft' });
      if (draftAttempt.success) {
        targetStatus = 'draft';
        validatedData = draftAttempt;
        draftFallbackCount += 1;
        console.warn(
          `  [draft-fallback] ${saint.name} (${saint.slug}) missing publishable biography fields; saving as draft.`,
        );
      }
    }

    if (!validatedData.success) {
      skippedCount += 1;
      const issue = validatedData.error.issues[0]?.message ?? 'Validation failed';
      console.warn(`  [skip] ${saint.name} (${saint.slug}): ${issue}`);
      continue;
    }

    const validated = validatedData.data;

    if (options.dryRun) {
      const mm = String(validated.feastMonth).padStart(2, '0');
      const dd = String(validated.feastDay).padStart(2, '0');
      console.log(
        `[dry-run] ${mm}/${dd} ${validated.name} (${validated.slug}) [${targetStatus}] — prayers: ${validated.prayers.length}, novena: ${validated.novena ? 'yes' : 'no'}, portrait: ${saint.portraitUrl ? 'remote' : 'monogram'}, source: ${validated.sourceUrl ?? 'none'}`,
      );
      importedCount += 1;
      if (validated.novena) novenaCount += 1;
      continue;
    }

    if (!admin) {
      throw new Error('Supabase admin client unavailable.');
    }

    const { data: existingSaint, error: lookupError } = await admin
      .from('saints')
      .select(
        'id, published_at, portrait_path, portrait_has_thumb, portrait_alt, portrait_credit, tint_primary, tint_secondary',
      )
      .eq('slug', validated.slug)
      .maybeSingle();

    if (lookupError) {
      throw new Error(`Lookup failed for ${validated.slug}: ${lookupError.message}`);
    }

    const previousPortraitPath = existingSaint?.portrait_path ?? null;
    let portraitPath: string | null =
      previousPortraitPath && PORTRAIT_PATH_PATTERN.test(previousPortraitPath)
        ? previousPortraitPath
        : null;
    let portraitHasThumb = Boolean(portraitPath && existingSaint?.portrait_has_thumb);
    let portraitAlt = existingSaint?.portrait_alt || validated.portraitAlt;
    let portraitCredit = existingSaint?.portrait_credit ?? validated.portraitCredit;
    let tintPrimary = existingSaint?.tint_primary || validated.tintPrimary;
    let tintSecondary = existingSaint?.tint_secondary || validated.tintSecondary;

    if (!portraitPath && saint.portraitUrl) {
      const processed = await downloadAndNormalizePortrait(saint.portraitUrl);
      if (processed) {
        const thumbPath = toPortraitThumbPath(processed.portraitPath);
        const { error: uploadError } = await admin.storage
          .from('saint-portraits')
          .upload(processed.portraitPath, processed.jpegBuffer, {
            contentType: 'image/jpeg',
            cacheControl: '31536000',
            upsert: false,
          });

        if (uploadError) {
          console.warn(
            `  [portrait] Storage upload failed for ${validated.slug} (${uploadError.message}); using monogram fallback.`,
          );
        } else {
          let thumbFailed = false;
          if (thumbPath) {
            const { error: thumbUploadError } = await admin.storage
              .from('saint-portraits')
              .upload(thumbPath, processed.thumbBuffer, {
                contentType: 'image/jpeg',
                cacheControl: '31536000',
                upsert: false,
              });

            if (thumbUploadError) {
              thumbFailed = true;
              console.warn(
                `  [portrait] Thumbnail upload failed for ${validated.slug} (${thumbUploadError.message}); using monogram fallback.`,
              );
              await admin.storage
                .from('saint-portraits')
                .remove([processed.portraitPath])
                .catch(() => undefined);
            }
          }

          if (!thumbFailed) {
            if (previousPortraitPath && previousPortraitPath !== processed.portraitPath) {
              const oldPaths = getPortraitStoragePaths(previousPortraitPath);
              if (oldPaths.length > 0) {
                await admin.storage
                  .from('saint-portraits')
                  .remove(oldPaths)
                  .catch(() => undefined);
              }
            }
            portraitPath = processed.portraitPath;
            portraitHasThumb = Boolean(thumbPath);
            portraitAlt = `Portrait of ${validated.name}`;
            portraitCredit = validated.sourceUrl ? `Source: ${validated.sourceUrl}` : null;
            tintPrimary = processed.tintPrimary;
            tintSecondary = processed.tintSecondary;
            uploadedPortraits += 1;
          }
        }
      }
    }

    // Upsert saint in-place on slug so user_favourites and user_novena_progress survive
    const { data: savedSaint, error: saintUpsertError } = await admin
      .from('saints')
      .upsert(
        {
          slug: validated.slug,
          name: validated.name,
          subtitle: validated.subtitle,
          feast_month: validated.feastMonth,
          feast_day: validated.feastDay,
          rank: validated.rank,
          lived: validated.lived,
          patron_of: validated.patronOf,
          honours: validated.honours,
          teaser: validated.teaser,
          background: validated.background,
          life: validated.life,
          message_quote: validated.messageQuote,
          message_source: validated.messageSource,
          message_text: validated.messageText,
          portrait_path: portraitPath,
          portrait_has_thumb: portraitPath ? portraitHasThumb : false,
          portrait_alt: portraitAlt,
          portrait_credit: portraitCredit,
          portrait_pos_x: validated.portraitPosX,
          portrait_pos_y: validated.portraitPosY,
          tint_primary: tintPrimary,
          tint_secondary: tintSecondary,
          source_url: validated.sourceUrl,
          status: targetStatus,
          published_at:
            targetStatus === 'published' ? (existingSaint?.published_at ?? nowIso) : existingSaint?.published_at ?? null,
        },
        { onConflict: 'slug' },
      )
      .select('id')
      .single();

    if (saintUpsertError || !savedSaint) {
      throw new Error(`Upsert failed for ${validated.slug}: ${saintUpsertError?.message}`);
    }

    if (validated.prayers.length > 0) {
      const { error: prayersUpsertError } = await admin.from('saint_prayers').upsert(
        validated.prayers.map((prayer, index) => ({
          saint_id: savedSaint.id,
          slug: prayer.slug,
          title: prayer.title,
          kind: prayer.kind,
          note: prayer.note,
          text: [...prayer.text],
          sort_order: index,
        })),
        { onConflict: 'saint_id,slug' },
      );

      if (prayersUpsertError) {
        throw new Error(
          `Upserting prayers failed for ${validated.slug}: ${prayersUpsertError.message}`,
        );
      }
    }

    if (validated.novena) {
      // Upsert saint_novenas in-place on saint_id so user_novena_progress is never wiped
      const { error: novenaUpsertError } = await admin.from('saint_novenas').upsert(
        {
          saint_id: savedSaint.id,
          title: validated.novena.title,
          when_prayed: validated.novena.whenPrayed,
          opening: [...validated.novena.opening],
          closing: [...validated.novena.closing],
          invocation: validated.novena.invocation,
          days: validated.novena.days,
        },
        { onConflict: 'saint_id' },
      );

      if (novenaUpsertError) {
        throw new Error(
          `Upserting novena failed for ${validated.slug}: ${novenaUpsertError.message}`,
        );
      }
      novenaCount += 1;
    }

    importedCount += 1;
    console.log(
      `Imported ${validated.name} (${validated.slug}) [${targetStatus}] — prayers: ${validated.prayers.length}, novena: ${validated.novena ? 'yes' : 'no'}, portrait: ${portraitPath ?? 'monogram'}`,
    );
  }

  console.log(
    `\n${options.dryRun ? 'Dry-run' : 'Import'} complete: ${importedCount} processed (${draftFallbackCount} draft fallbacks, ${skippedCount} skipped), ${novenaCount} novenas matched, ${uploadedPortraits} new portrait(s) normalized.`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
