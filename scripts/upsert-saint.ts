import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  renderSaintsCalendarMarkdown,
  type CalendarLedgerRow,
} from '@/lib/saints/calendar-ledger';
import { getPortraitStoragePaths, getSaintTeaser, toPortraitThumbPath } from '@/lib/saints/format';
import {
  findMatchingPortraitFilename,
  formatFeastDatePrefix,
  lookupPortraitCredit,
  parsePortraitCreditsManifest,
  parsePortraitFilenameDate,
  type PortraitCreditsManifest,
} from '@/lib/saints/local-portraits';
import { resolveCanonicalSaintSlug } from '@/lib/saints/mycatholic-parser';
import {
  CURATED_SAINT_NOVENAS,
  CURATED_SAINT_PRAYERS,
  mergeCuratedSaintPrayers,
} from '@/lib/saints/novena-seed-data';
import {
  SaintDraftSchema,
  SaintNovenaInputSchema,
  SaintPrayerInputSchema,
  SaintPublishSchema,
  deduplicatePrayerSlugs,
} from '@/lib/saints/schemas';
import {
  MAX_PORTRAIT_UPLOAD_BYTES,
  PORTRAIT_PATH_PATTERN,
  detectSupportedImageFormat,
  normalizePortraitBuffer,
} from '@/lib/saints/tint';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/database.types';

const DEFAULT_PORTRAITS_DIR = 'imports/portraits';
const DEFAULT_CALENDAR_FILE = 'tasks/saints-calendar.md';
const DEFAULT_TINT_PRIMARY = '#0a2a59';
const DEFAULT_TINT_SECONDARY = '#1c4478';

interface CliOptions {
  file: string | null;
  draft: boolean;
  forcePortrait: boolean;
  skipExistingDates: boolean;
  replacePrayers: boolean;
  syncPortraits: boolean;
  syncCalendar: boolean;
  noCalendar: boolean;
  updateCredits: boolean;
  portraitsDir: string;
  calendarFile: string;
  dryRun: boolean;
  help: boolean;
}

const RawPrayerInputSchema = z.object({
  slug: z.string().trim().optional(),
  title: z.string().trim().min(1),
  kind: z.string().trim().optional().default('Closing Prayer'),
  note: z.string().trim().nullable().optional(),
  text: z.array(z.string().trim().min(1)).min(1),
});

const RawSaintInputSchema = z.object({
  slug: z.string().trim().optional(),
  name: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(180).nullable().optional(),
  feastMonth: z.number().int().min(1).max(12),
  feastDay: z.number().int().min(1).max(31),
  rank: z.string().trim().max(60).nullable().optional(),
  lived: z.string().trim().max(80).nullable().optional(),
  patronOf: z.array(z.string().trim()).optional().default([]),
  honours: z.string().trim().max(180).nullable().optional(),
  teaser: z.string().trim().max(240).nullable().optional(),
  background: z.string().trim().default(''),
  life: z.array(z.string().trim().min(1)).optional().default([]),
  messageQuote: z.string().trim().nullable().optional(),
  messageSource: z.string().trim().nullable().optional(),
  messageText: z.string().trim().nullable().optional(),
  portraitAlt: z.string().trim().max(240).optional(),
  portraitCredit: z.string().trim().nullable().optional(),
  portraitPosX: z.number().int().min(0).max(100).optional().default(50),
  portraitPosY: z.number().int().min(0).max(100).optional().default(20),
  sourceUrl: z.string().trim().nullable().optional(),
  prayers: z.array(RawPrayerInputSchema).optional().default([]),
  novena: SaintNovenaInputSchema.nullable().optional().default(null),
  status: z.enum(['draft', 'published']).optional(),
});

type RawSaintInput = z.infer<typeof RawSaintInputSchema>;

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
    file: null,
    draft: false,
    forcePortrait: false,
    skipExistingDates: false,
    replacePrayers: false,
    syncPortraits: false,
    syncCalendar: false,
    noCalendar: false,
    updateCredits: false,
    portraitsDir: DEFAULT_PORTRAITS_DIR,
    calendarFile: DEFAULT_CALENDAR_FILE,
    dryRun: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--draft') {
      options.draft = true;
    } else if (arg === '--force-portrait' || arg === '--force') {
      options.forcePortrait = true;
    } else if (arg === '--skip-existing-dates') {
      options.skipExistingDates = true;
    } else if (arg === '--replace-prayers') {
      options.replacePrayers = true;
    } else if (arg === '--sync-portraits') {
      options.syncPortraits = true;
    } else if (arg === '--sync-calendar') {
      options.syncCalendar = true;
    } else if (arg === '--no-calendar') {
      options.noCalendar = true;
    } else if (arg === '--update-credits') {
      options.updateCredits = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg.startsWith('--file=')) {
      const value = arg.slice('--file='.length).trim();
      if (!value) {
        throw new Error('--file requires a JSON file path.');
      }
      options.file = value;
    } else if (arg.startsWith('--portraits-dir=')) {
      const value = arg.slice('--portraits-dir='.length).trim();
      if (!value) {
        throw new Error('--portraits-dir requires a directory path.');
      }
      options.portraitsDir = value;
    } else if (arg.startsWith('--calendar-file=')) {
      const value = arg.slice('--calendar-file='.length).trim();
      if (!value) {
        throw new Error('--calendar-file requires a markdown file path.');
      }
      options.calendarFile = value;
    } else {
      throw new Error(`Unknown CLI argument: ${arg}. Pass --help for usage.`);
    }
  }

  return options;
}

function printUsage(): void {
  console.log(`SAINTLY — Local Saint Upsert, Portrait Sync & Calendar Ledger

Usage:
  npm run upsert:saint -- --file=<path.json> [--draft] [--skip-existing-dates] [--force-portrait] [--replace-prayers] [--no-calendar] [--dry-run]
  npm run sync:portraits [-- --force] [--update-credits] [--no-calendar] [--dry-run]
  npm run sync:calendar [-- --calendar-file=tasks/saints-calendar.md]

Options:
  --file=<path.json>       JSON file containing a single saint object or array of saints
  --draft                  Save saint(s) as draft instead of published (default: published)
  --skip-existing-dates    Skip any saint whose (feast_month, feast_day) already exists in Supabase
  --force-portrait,--force Replace an existing portrait when a matching local file exists
  --replace-prayers        Delete existing saint_prayers rows whose slug is absent from the input JSON
  --sync-portraits         Attach local MM-DD.<ext> / MM-DD-<slug>.<ext> files to existing saints
  --update-credits         Update portrait_credit / alt / focal point from credits.json for existing portraits
  --sync-calendar          Regenerate metadata-only tasks/saints-calendar.md from Supabase
  --no-calendar            Skip regenerating tasks/saints-calendar.md after DB updates
  --portraits-dir=<dir>    Portrait folder path (default: imports/portraits)
  --calendar-file=<path>   Calendar ledger path (default: tasks/saints-calendar.md)
  --dry-run                Validate and preview without writing to Supabase, Storage, or ledger
  --help, -h               Show this help message
`);
}

function listPortraitFilenames(portraitsDir: string): string[] {
  if (!fs.existsSync(portraitsDir)) {
    return [];
  }
  return fs
    .readdirSync(portraitsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

function loadPortraitCreditsManifest(portraitsDir: string): PortraitCreditsManifest {
  const creditsPath = path.join(portraitsDir, 'credits.json');
  if (!fs.existsSync(creditsPath)) {
    return {};
  }
  const raw: unknown = JSON.parse(fs.readFileSync(creditsPath, 'utf8'));
  return parsePortraitCreditsManifest(raw);
}

async function normalizeAndUploadLocalPortrait(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  fullFilePath: string,
  oldPortraitPath: string | null,
): Promise<{
  portraitPath: string;
  tintPrimary: string;
  tintSecondary: string;
} | null> {
  const fileBuffer = fs.readFileSync(fullFilePath);
  if (fileBuffer.byteLength === 0 || fileBuffer.byteLength > MAX_PORTRAIT_UPLOAD_BYTES) {
    console.warn(
      `  [portrait] Skipping ${path.basename(fullFilePath)} (size ${fileBuffer.byteLength} bytes outside limit).`,
    );
    return null;
  }

  const detectedFormat = detectSupportedImageFormat(new Uint8Array(fileBuffer));
  if (!detectedFormat) {
    console.warn(
      `  [portrait] Skipping ${path.basename(fullFilePath)} (unsupported or unrecognized image signature).`,
    );
    return null;
  }

  const normalized = await normalizePortraitBuffer(fileBuffer);
  const portraitPath = `${crypto.randomUUID()}.jpg`;
  const thumbPath = toPortraitThumbPath(portraitPath);

  const { error: uploadError } = await admin.storage
    .from('saint-portraits')
    .upload(portraitPath, normalized.jpegBuffer, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Storage upload failed for ${path.basename(fullFilePath)}: ${uploadError.message}`);
  }

  if (thumbPath) {
    const { error: thumbUploadError } = await admin.storage
      .from('saint-portraits')
      .upload(thumbPath, normalized.thumbBuffer, {
        contentType: 'image/jpeg',
        cacheControl: '31536000',
        upsert: false,
      });

    if (thumbUploadError) {
      await admin.storage
        .from('saint-portraits')
        .remove([portraitPath])
        .catch(() => undefined);
      throw new Error(
        `Thumbnail upload failed for ${path.basename(fullFilePath)}: ${thumbUploadError.message}`,
      );
    }
  }

  if (oldPortraitPath && PORTRAIT_PATH_PATTERN.test(oldPortraitPath) && oldPortraitPath !== portraitPath) {
    const pathsToRemove = getPortraitStoragePaths(oldPortraitPath);
    if (pathsToRemove.length > 0) {
      await admin.storage
        .from('saint-portraits')
        .remove(pathsToRemove)
        .catch(() => undefined);
    }
  }

  return {
    portraitPath,
    tintPrimary: normalized.tintPrimary,
    tintSecondary: normalized.tintSecondary,
  };
}

function normalizeRawSaintRecords(rawJson: unknown): RawSaintInput[] {
  const items = Array.isArray(rawJson) ? rawJson : [rawJson];
  return items.map((item, index) => {
    const parsed = RawSaintInputSchema.safeParse(item);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const fieldPath = issue?.path?.join('.') || 'root';
      throw new Error(`Invalid saint JSON at index ${index} (${fieldPath}): ${issue?.message}`);
    }
    return parsed.data;
  });
}

async function fetchAllSaintPrayerCounts(
  admin: ReturnType<typeof createAdminSupabaseClient>,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await admin
      .from('saint_prayers')
      .select('saint_id')
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Failed loading saint_prayers for calendar ledger: ${error.message}`);
    }

    const batch = data ?? [];
    for (const row of batch) {
      counts.set(row.saint_id, (counts.get(row.saint_id) ?? 0) + 1);
    }

    if (batch.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return counts;
}

async function syncCalendarLedger(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  calendarFilePath: string,
): Promise<void> {
  const [saintsResult, novenasResult, prayerCounts] = await Promise.all([
    admin
      .from('saints')
      .select('id, slug, name, feast_month, feast_day, status, portrait_path, source_url')
      .order('feast_month', { ascending: true })
      .order('feast_day', { ascending: true })
      .order('slug', { ascending: true }),
    admin.from('saint_novenas').select('saint_id'),
    fetchAllSaintPrayerCounts(admin),
  ]);

  if (saintsResult.error) {
    throw new Error(`Failed loading saints for calendar ledger: ${saintsResult.error.message}`);
  }
  if (novenasResult.error) {
    throw new Error(`Failed loading saint_novenas for calendar ledger: ${novenasResult.error.message}`);
  }

  const novenaSaintIds = new Set((novenasResult.data ?? []).map((row) => row.saint_id));
  const ledgerRows: CalendarLedgerRow[] = (saintsResult.data ?? []).map((saint) => ({
    feastMonth: saint.feast_month,
    feastDay: saint.feast_day,
    name: saint.name,
    slug: saint.slug,
    status: saint.status === 'published' ? 'published' : 'draft',
    hasPortrait: Boolean(saint.portrait_path && PORTRAIT_PATH_PATTERN.test(saint.portrait_path)),
    prayerCount: prayerCounts.get(saint.id) ?? 0,
    hasNovena: novenaSaintIds.has(saint.id),
    sourceUrl: saint.source_url,
  }));

  const markdown = renderSaintsCalendarMarkdown(ledgerRows);
  fs.mkdirSync(path.dirname(calendarFilePath), { recursive: true });
  fs.writeFileSync(calendarFilePath, markdown, 'utf8');
  console.log(
    `[calendar] Synced ${ledgerRows.length} saint(s) to ${path.relative(process.cwd(), calendarFilePath) || calendarFilePath}.`,
  );
}

async function loadPopulatedDateMap(
  admin: ReturnType<typeof createAdminSupabaseClient>,
): Promise<Map<string, string[]>> {
  const { data, error } = await admin
    .from('saints')
    .select('feast_month, feast_day, slug')
    .order('feast_month', { ascending: true })
    .order('feast_day', { ascending: true })
    .order('slug', { ascending: true });

  if (error) {
    throw new Error(`Failed checking existing dates in Supabase: ${error.message}`);
  }

  const byDate = new Map<string, string[]>();
  for (const row of data ?? []) {
    const key = formatFeastDatePrefix(row.feast_month, row.feast_day);
    const list = byDate.get(key) ?? [];
    list.push(row.slug);
    byDate.set(key, list);
  }
  return byDate;
}

async function runUpsertFromFile(
  options: CliOptions,
  portraitsDir: string,
  calendarFilePath: string,
): Promise<void> {
  if (!options.file) {
    throw new Error('Provide --file=<path.json>, --sync-portraits, or --sync-calendar.');
  }

  const resolvedFile = path.resolve(process.cwd(), options.file);
  if (!fs.existsSync(resolvedFile)) {
    throw new Error(`Input JSON file not found: ${resolvedFile}`);
  }

  const rawJson: unknown = JSON.parse(fs.readFileSync(resolvedFile, 'utf8'));
  const rawSaints = normalizeRawSaintRecords(rawJson);
  const portraitFiles = listPortraitFilenames(portraitsDir);
  const creditsManifest = loadPortraitCreditsManifest(portraitsDir);
  const admin =
    !options.dryRun || options.skipExistingDates ? createAdminSupabaseClient() : null;
  const populatedDates =
    options.skipExistingDates && admin ? await loadPopulatedDateMap(admin) : null;
  const nowIso = new Date().toISOString();
  let savedCount = 0;

  for (const raw of rawSaints) {
    const slug = resolveCanonicalSaintSlug(raw.slug?.trim() || raw.name);
    const cleanedPrayers = deduplicatePrayerSlugs(
      raw.prayers.map((prayer, idx) => ({
        slug: prayer.slug?.trim() || (idx === 0 ? 'closing-prayer' : `prayer-${idx + 1}`),
        title: prayer.title,
        kind: prayer.kind || 'Closing Prayer',
        note: prayer.note ?? null,
        text: prayer.text,
      })),
    );
    const mergedPrayers = mergeCuratedSaintPrayers(
      cleanedPrayers,
      CURATED_SAINT_PRAYERS[slug],
    ).map((prayer) => SaintPrayerInputSchema.parse(prayer));

    const resolvedNovena = raw.novena ?? CURATED_SAINT_NOVENAS[slug] ?? null;
    const resolvedLife =
      raw.life.length > 0
        ? raw.life
        : raw.background.trim().length > 0
          ? [raw.background.trim()]
          : [];
    const resolvedTeaser =
      raw.teaser?.trim() ||
      getSaintTeaser(null, raw.background, 200) ||
      null;

    const targetStatus: 'draft' | 'published' = options.draft
      ? 'draft'
      : (raw.status ?? 'published');

    const candidatePayload = {
      slug,
      name: raw.name,
      subtitle: raw.subtitle ?? null,
      feastMonth: raw.feastMonth,
      feastDay: raw.feastDay,
      rank: raw.rank ?? null,
      lived: raw.lived ?? null,
      patronOf: raw.patronOf.map((tag) => tag.trim()).filter(Boolean),
      honours: raw.honours ?? null,
      teaser: resolvedTeaser,
      background: raw.background,
      life: resolvedLife,
      messageQuote: raw.messageQuote ?? null,
      messageSource: raw.messageSource ?? null,
      messageText: raw.messageText ?? null,
      portraitPath: null,
      portraitAlt: raw.portraitAlt?.trim() || `Portrait of ${raw.name}`,
      portraitCredit: raw.portraitCredit ?? null,
      portraitPosX: raw.portraitPosX,
      portraitPosY: raw.portraitPosY,
      tintPrimary: DEFAULT_TINT_PRIMARY,
      tintSecondary: DEFAULT_TINT_SECONDARY,
      sourceUrl: raw.sourceUrl ?? null,
      prayers: mergedPrayers,
      novena: resolvedNovena,
    };

    const validatedResult =
      targetStatus === 'published'
        ? SaintPublishSchema.safeParse({ ...candidatePayload, status: 'published' })
        : SaintDraftSchema.safeParse({ ...candidatePayload, status: 'draft' });

    if (!validatedResult.success) {
      const issue = validatedResult.error.issues[0];
      throw new Error(
        `Validation failed for "${raw.name}" (${slug}): ${issue?.message ?? 'Invalid fields.'}`,
      );
    }

    const validated = validatedResult.data;
    const matchedPortraitFile = findMatchingPortraitFilename(
      portraitFiles,
      validated.feastMonth,
      validated.feastDay,
      validated.slug,
    );
    const datePrefix = formatFeastDatePrefix(validated.feastMonth, validated.feastDay);

    if (options.skipExistingDates && populatedDates?.has(datePrefix)) {
      const existingSlugs = populatedDates.get(datePrefix) ?? [];
      console.log(
        `[skip-existing] ${datePrefix} already populated in Supabase (${existingSlugs.join(', ')}); skipping ${validated.name} (${validated.slug}).`,
      );
      continue;
    }

    if (options.dryRun) {
      console.log(
        `[dry-run] ${datePrefix} ${validated.name} (${validated.slug}) [${targetStatus}] — portrait: ${matchedPortraitFile ?? `monogram (drop imports/portraits/${datePrefix}.jpg)`}, prayers: ${validated.prayers.length}, novena: ${validated.novena ? 'yes' : 'no'}`,
      );
      continue;
    }

    if (!admin) {
      throw new Error('Supabase admin client unavailable.');
    }

    const { data: existingSaint, error: lookupError } = await admin
      .from('saints')
      .select(
        'id, published_at, portrait_path, portrait_has_thumb, portrait_alt, portrait_credit, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary',
      )
      .eq('slug', validated.slug)
      .maybeSingle();

    if (lookupError) {
      throw new Error(`Lookup failed for ${validated.slug}: ${lookupError.message}`);
    }

    const creditEntry = lookupPortraitCredit(creditsManifest, matchedPortraitFile, validated.slug);

    let portraitPath: string | null =
      existingSaint?.portrait_path && PORTRAIT_PATH_PATTERN.test(existingSaint.portrait_path)
        ? existingSaint.portrait_path
        : null;
    let portraitHasThumb = Boolean(portraitPath && existingSaint?.portrait_has_thumb);
    let tintPrimary = existingSaint?.tint_primary || validated.tintPrimary;
    let tintSecondary = existingSaint?.tint_secondary || validated.tintSecondary;
    let portraitAlt = existingSaint?.portrait_alt || validated.portraitAlt;
    let portraitCredit = existingSaint?.portrait_credit ?? validated.portraitCredit;
    let portraitPosX = existingSaint?.portrait_pos_x ?? validated.portraitPosX;
    let portraitPosY = existingSaint?.portrait_pos_y ?? validated.portraitPosY;
    let portraitSummary = portraitPath ? `kept existing (${portraitPath})` : 'monogram';

    if (matchedPortraitFile && (!portraitPath || options.forcePortrait)) {
      const fullPortraitPath = path.join(portraitsDir, matchedPortraitFile);
      const uploaded = await normalizeAndUploadLocalPortrait(admin, fullPortraitPath, portraitPath);
      if (uploaded) {
        portraitPath = uploaded.portraitPath;
        portraitHasThumb = true;
        tintPrimary = uploaded.tintPrimary;
        tintSecondary = uploaded.tintSecondary;
        if (!portraitCredit && creditEntry?.portraitCredit) {
          portraitCredit = creditEntry.portraitCredit;
        }
        if (creditEntry?.portraitAlt && (!existingSaint?.portrait_alt || options.forcePortrait)) {
          portraitAlt = creditEntry.portraitAlt;
        }
        if (creditEntry?.portraitPosX !== undefined) {
          portraitPosX = creditEntry.portraitPosX;
        }
        if (creditEntry?.portraitPosY !== undefined) {
          portraitPosY = creditEntry.portraitPosY;
        }
        portraitSummary = `uploaded from ${matchedPortraitFile} -> ${portraitPath}`;
      }
    }

    const saintRow: Database['public']['Tables']['saints']['Insert'] = {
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
      portrait_pos_x: portraitPosX,
      portrait_pos_y: portraitPosY,
      tint_primary: tintPrimary,
      tint_secondary: tintSecondary,
      source_url: validated.sourceUrl,
      status: targetStatus,
      published_at:
        targetStatus === 'published'
          ? (existingSaint?.published_at ?? nowIso)
          : (existingSaint?.published_at ?? null),
    };

    const { data: upsertedSaint, error: upsertError } = await admin
      .from('saints')
      .upsert(saintRow, { onConflict: 'slug' })
      .select('id, slug')
      .single();

    if (upsertError || !upsertedSaint) {
      throw new Error(`Upsert failed for ${validated.slug}: ${upsertError?.message ?? 'no row'}`);
    }

    for (let idx = 0; idx < validated.prayers.length; idx += 1) {
      const prayer = validated.prayers[idx];
      const { error: prayerError } = await admin.from('saint_prayers').upsert(
        {
          saint_id: upsertedSaint.id,
          slug: prayer.slug,
          title: prayer.title,
          kind: prayer.kind,
          note: prayer.note,
          text: prayer.text,
          sort_order: idx,
        },
        { onConflict: 'saint_id,slug' },
      );
      if (prayerError) {
        throw new Error(
          `Upsert prayer "${prayer.slug}" for ${validated.slug} failed: ${prayerError.message}`,
        );
      }
    }

    if (options.replacePrayers) {
      const { data: existingPrayers, error: existingPrayersError } = await admin
        .from('saint_prayers')
        .select('id, slug')
        .eq('saint_id', upsertedSaint.id);

      if (existingPrayersError) {
        throw new Error(
          `Failed loading existing prayers for ${validated.slug}: ${existingPrayersError.message}`,
        );
      }

      const incomingPrayerSlugs = new Set(validated.prayers.map((prayer) => prayer.slug));
      const staleIds = (existingPrayers ?? [])
        .filter((row) => !incomingPrayerSlugs.has(row.slug))
        .map((row) => row.id);

      if (staleIds.length > 0) {
        const { error: deleteError } = await admin
          .from('saint_prayers')
          .delete()
          .in('id', staleIds);

        if (deleteError) {
          throw new Error(
            `Failed deleting stale prayers for ${validated.slug}: ${deleteError.message}`,
          );
        }
      }
    }

    if (validated.novena) {
      const { error: novenaError } = await admin.from('saint_novenas').upsert(
        {
          saint_id: upsertedSaint.id,
          title: validated.novena.title,
          when_prayed: validated.novena.whenPrayed,
          opening: validated.novena.opening,
          closing: validated.novena.closing,
          invocation: validated.novena.invocation,
          days: validated.novena.days,
        },
        { onConflict: 'saint_id' },
      );
      if (novenaError) {
        throw new Error(`Upsert novena for ${validated.slug} failed: ${novenaError.message}`);
      }
    }

    console.log(
      `[saved] ${datePrefix} ${validated.name} (${upsertedSaint.slug}) [${targetStatus}]`,
    );
    console.log(`  id: ${upsertedSaint.id}`);
    console.log(`  reader: /saints/${upsertedSaint.slug}`);
    console.log(`  admin:  /admin/saints/${upsertedSaint.id}`);
    console.log(
      `  portrait: ${portraitSummary}${!portraitPath ? ` (drop imports/portraits/${datePrefix}.jpg and run npm run sync:portraits)` : ''}`,
    );
    console.log(
      `  prayers: ${validated.prayers.length}, novena: ${validated.novena ? 'yes' : 'no'}`,
    );
    savedCount += 1;
    if (populatedDates) {
      const existingSlugs = populatedDates.get(datePrefix) ?? [];
      if (!existingSlugs.includes(upsertedSaint.slug)) {
        existingSlugs.push(upsertedSaint.slug);
      }
      populatedDates.set(datePrefix, existingSlugs);
    }
  }

  if (!options.dryRun && !options.noCalendar && admin && savedCount > 0) {
    await syncCalendarLedger(admin, calendarFilePath);
  }
}

async function runSyncPortraits(
  options: CliOptions,
  portraitsDir: string,
  calendarFilePath: string,
): Promise<void> {
  const filenames = listPortraitFilenames(portraitsDir);
  const creditsManifest = loadPortraitCreditsManifest(portraitsDir);
  const parsedFiles = filenames
    .map((filename) => ({
      filename,
      parsed: parsePortraitFilenameDate(filename),
    }))
    .filter(
      (
        entry,
      ): entry is {
        filename: string;
        parsed: NonNullable<ReturnType<typeof parsePortraitFilenameDate>>;
      } => entry.parsed !== null,
    );

  if (parsedFiles.length === 0 && !options.updateCredits) {
    console.log(
      `No date-named portraits found in ${path.relative(process.cwd(), portraitsDir) || portraitsDir} (expected MM-DD.<ext> or MM-DD-<slug>.<ext>).`,
    );
    return;
  }

  const admin = createAdminSupabaseClient();
  const { data: saints, error } = await admin
    .from('saints')
    .select(
      'id, slug, name, feast_month, feast_day, portrait_path, portrait_alt, portrait_credit, portrait_pos_x, portrait_pos_y',
    )
    .order('feast_month', { ascending: true })
    .order('feast_day', { ascending: true })
    .order('slug', { ascending: true });

  if (error) {
    throw new Error(`Failed loading saints for portrait sync: ${error.message}`);
  }

  const allSaints = saints ?? [];
  const saintsByDate = new Map<string, typeof allSaints>();
  for (const saint of allSaints) {
    const key = formatFeastDatePrefix(saint.feast_month, saint.feast_day);
    const group = saintsByDate.get(key) ?? [];
    group.push(saint);
    saintsByDate.set(key, group);
  }

  let updatedCount = 0;
  let creditsUpdatedCount = 0;
  let skippedCount = 0;
  const matchedFilenames = new Set<string>();

  for (const saint of allSaints) {
    const dateKey = formatFeastDatePrefix(saint.feast_month, saint.feast_day);
    const hasExistingPortrait = Boolean(
      saint.portrait_path && PORTRAIT_PATH_PATTERN.test(saint.portrait_path),
    );

    if (hasExistingPortrait && !options.forcePortrait) {
      const candidate = findMatchingPortraitFilename(
        parsedFiles.map((entry) => entry.filename),
        saint.feast_month,
        saint.feast_day,
        saint.slug,
      );
      if (candidate) {
        matchedFilenames.add(candidate);
      }

      if (options.updateCredits) {
        const creditEntry = lookupPortraitCredit(creditsManifest, candidate, saint.slug);
        if (creditEntry) {
          const patch: Database['public']['Tables']['saints']['Update'] = {};
          if (
            creditEntry.portraitCredit !== undefined &&
            creditEntry.portraitCredit !== saint.portrait_credit
          ) {
            patch.portrait_credit = creditEntry.portraitCredit;
          }
          if (creditEntry.portraitAlt && creditEntry.portraitAlt !== saint.portrait_alt) {
            patch.portrait_alt = creditEntry.portraitAlt;
          }
          if (
            creditEntry.portraitPosX !== undefined &&
            creditEntry.portraitPosX !== saint.portrait_pos_x
          ) {
            patch.portrait_pos_x = creditEntry.portraitPosX;
          }
          if (
            creditEntry.portraitPosY !== undefined &&
            creditEntry.portraitPosY !== saint.portrait_pos_y
          ) {
            patch.portrait_pos_y = creditEntry.portraitPosY;
          }

          if (Object.keys(patch).length > 0) {
            if (options.dryRun) {
              console.log(
                `[dry-run] Would update portrait metadata for ${saint.name} (${saint.slug}): ${Object.keys(patch).join(', ')}`,
              );
              creditsUpdatedCount += 1;
              continue;
            }
            const { error: metaError } = await admin.from('saints').update(patch).eq('id', saint.id);
            if (metaError) {
              throw new Error(`Failed updating portrait metadata for ${saint.slug}: ${metaError.message}`);
            }
            creditsUpdatedCount += 1;
            console.log(
              `[credits] Updated ${saint.name} (${saint.slug}): ${Object.keys(patch).join(', ')}`,
            );
            continue;
          }
        }
      }

      if (candidate) {
        skippedCount += 1;
      }
      continue;
    }

    const slugSpecific = parsedFiles.find(
      (entry) =>
        entry.parsed.feastMonth === saint.feast_month &&
        entry.parsed.feastDay === saint.feast_day &&
        entry.parsed.slug === saint.slug,
    );

    let chosenFile = slugSpecific?.filename ?? null;

    if (!chosenFile) {
      const bareDateFile = parsedFiles.find(
        (entry) =>
          entry.parsed.feastMonth === saint.feast_month &&
          entry.parsed.feastDay === saint.feast_day &&
          entry.parsed.slug === null,
      );
      if (bareDateFile) {
        const sameDateSaints = saintsByDate.get(dateKey) ?? [];
        const eligibleOnDate = options.forcePortrait
          ? sameDateSaints
          : sameDateSaints.filter(
              (item) => !(item.portrait_path && PORTRAIT_PATH_PATTERN.test(item.portrait_path)),
            );

        if (sameDateSaints.length === 1 || eligibleOnDate.length === 1) {
          chosenFile = bareDateFile.filename;
        } else {
          console.warn(
            `[ambiguous] ${bareDateFile.filename} matches ${sameDateSaints.length} saints on ${dateKey} (${sameDateSaints.map((item) => item.slug).join(', ')}). Rename to ${dateKey}-<slug>.<ext> to assign specifically.`,
          );
          matchedFilenames.add(bareDateFile.filename);
          continue;
        }
      }
    }

    if (!chosenFile) {
      continue;
    }

    matchedFilenames.add(chosenFile);
    const creditEntry = lookupPortraitCredit(creditsManifest, chosenFile, saint.slug);

    if (options.dryRun) {
      console.log(
        `[dry-run] Would attach ${chosenFile} -> ${saint.name} (${saint.slug})${creditEntry?.portraitCredit ? ` [${creditEntry.portraitCredit}]` : ''}`,
      );
      updatedCount += 1;
      continue;
    }

    const uploaded = await normalizeAndUploadLocalPortrait(
      admin,
      path.join(portraitsDir, chosenFile),
      saint.portrait_path,
    );
    if (!uploaded) {
      continue;
    }

    const updatePayload: Database['public']['Tables']['saints']['Update'] = {
      portrait_path: uploaded.portraitPath,
      portrait_has_thumb: true,
      portrait_alt: creditEntry?.portraitAlt || saint.portrait_alt || `Portrait of ${saint.name}`,
      tint_primary: uploaded.tintPrimary,
      tint_secondary: uploaded.tintSecondary,
    };

    if (creditEntry?.portraitCredit !== undefined) {
      updatePayload.portrait_credit = creditEntry.portraitCredit;
    }
    if (creditEntry?.portraitPosX !== undefined) {
      updatePayload.portrait_pos_x = creditEntry.portraitPosX;
    }
    if (creditEntry?.portraitPosY !== undefined) {
      updatePayload.portrait_pos_y = creditEntry.portraitPosY;
    }

    const { error: updateError } = await admin
      .from('saints')
      .update(updatePayload)
      .eq('id', saint.id);

    if (updateError) {
      throw new Error(`Failed updating portrait for ${saint.slug}: ${updateError.message}`);
    }

    updatedCount += 1;
    console.log(`[attached] ${chosenFile} -> ${saint.name} (${saint.slug}) [${uploaded.portraitPath}]`);
  }

  const unmatchedFiles = parsedFiles
    .map((entry) => entry.filename)
    .filter((filename) => !matchedFilenames.has(filename));

  console.log(
    `Portrait sync complete — updated: ${updatedCount}, credits updated: ${creditsUpdatedCount}, skipped (already had portrait): ${skippedCount}, unmatched files: ${unmatchedFiles.length}.`,
  );
  if (unmatchedFiles.length > 0) {
    console.log(`Unmatched portrait files: ${unmatchedFiles.join(', ')}`);
  }

  if (!options.dryRun && !options.noCalendar && updatedCount > 0) {
    await syncCalendarLedger(admin, calendarFilePath);
  }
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

  const portraitsDir = path.resolve(root, options.portraitsDir);
  const calendarFilePath = path.resolve(root, options.calendarFile);

  if (options.syncCalendar) {
    const admin = createAdminSupabaseClient();
    await syncCalendarLedger(admin, calendarFilePath);
    return;
  }

  if (options.syncPortraits) {
    await runSyncPortraits(options, portraitsDir, calendarFilePath);
    return;
  }

  await runUpsertFromFile(options, portraitsDir, calendarFilePath);
}

main().catch((err) => {
  console.error('upsert-saint failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
