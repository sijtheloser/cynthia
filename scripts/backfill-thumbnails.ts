import fs from 'node:fs';
import path from 'node:path';
import { toPortraitThumbPath } from '@/lib/saints/format';
import { generatePortraitThumbnailBuffer } from '@/lib/saints/tint';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

interface CliOptions {
  dryRun: boolean;
  force: boolean;
  limit: number | null;
  help: boolean;
}

interface BackfillSaintRow {
  id: string;
  slug: string;
  name: string;
  portrait_path: string | null;
  portrait_has_thumb: boolean;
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
    force: false,
    limit: null,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg.startsWith('--limit=')) {
      const value = Number.parseInt(arg.slice('--limit='.length), 10);
      if (!Number.isInteger(value) || value < 1) {
        throw new Error(`Invalid --limit value "${arg}". Expected a positive integer.`);
      }
      options.limit = value;
    } else {
      throw new Error(`Unknown CLI argument: ${arg}. Pass --help for usage.`);
    }
  }

  return options;
}

function printUsage(): void {
  console.log(`SAINTLY — Portrait Thumbnail Backfill (<= 256px)

Usage:
  npx tsx scripts/backfill-thumbnails.ts [options]

Options:
  --dry-run      Preview saints that would receive thumbnails without writing to Storage or DB
  --limit=<N>    Process at most N eligible saints
  --force        Regenerate and re-upload thumbnails even when portrait_has_thumb is already true
  --help, -h     Show this help message
`);
}

async function fetchAllCandidateSaints(
  admin: ReturnType<typeof createAdminSupabaseClient>,
): Promise<BackfillSaintRow[]> {
  const rows: BackfillSaintRow[] = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await admin
      .from('saints')
      .select('id, slug, name, portrait_path, portrait_has_thumb')
      .not('portrait_path', 'is', null)
      .order('feast_month', { ascending: true })
      .order('feast_day', { ascending: true })
      .order('slug', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Failed loading saints for thumbnail backfill: ${error.message}`);
    }

    const batch = (data ?? []) as BackfillSaintRow[];
    rows.push(...batch);

    if (batch.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return rows;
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

  const admin = createAdminSupabaseClient();
  const allRows = await fetchAllCandidateSaints(admin);

  const eligible = allRows.filter((row) => {
    if (!toPortraitThumbPath(row.portrait_path)) {
      return false;
    }
    return options.force ? true : !row.portrait_has_thumb;
  });

  const targets = options.limit !== null ? eligible.slice(0, options.limit) : eligible;

  if (targets.length === 0) {
    console.log('No saints require portrait thumbnail backfill.');
    return;
  }

  let updatedCount = 0;
  let failedCount = 0;

  for (const saint of targets) {
    const portraitPath = saint.portrait_path!.trim().replace(/^\/+/, '');
    const thumbPath = toPortraitThumbPath(portraitPath)!;

    if (options.dryRun) {
      console.log(`[dry-run] Would backfill ${thumbPath} for ${saint.name} (${saint.slug})`);
      updatedCount += 1;
      continue;
    }

    try {
      const { data: downloadedBlob, error: downloadError } = await admin.storage
        .from('saint-portraits')
        .download(portraitPath);

      if (downloadError || !downloadedBlob) {
        throw new Error(downloadError?.message || 'Empty storage response');
      }

      const sourceBuffer = Buffer.from(await downloadedBlob.arrayBuffer());
      const thumbBuffer = await generatePortraitThumbnailBuffer(sourceBuffer);

      const { error: uploadError } = await admin.storage
        .from('saint-portraits')
        .upload(thumbPath, thumbBuffer, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: true,
        });

      if (uploadError) {
        throw new Error(`Upload failed: ${uploadError.message}`);
      }

      const { error: updateError } = await admin
        .from('saints')
        .update({ portrait_has_thumb: true })
        .eq('id', saint.id);

      if (updateError) {
        throw new Error(`DB update failed: ${updateError.message}`);
      }

      updatedCount += 1;
      console.log(`[backfilled] ${saint.slug} -> ${thumbPath}`);
    } catch (err) {
      failedCount += 1;
      console.error(
        `[error] ${saint.slug} (${portraitPath}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  console.log(
    `${options.dryRun ? 'Dry-run' : 'Backfill'} complete: ${updatedCount} succeeded, ${failedCount} failed (out of ${eligible.length} eligible).`,
  );

  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('backfill-thumbnails failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
