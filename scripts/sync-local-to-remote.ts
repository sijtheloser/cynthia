import { createClient } from '@supabase/supabase-js';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const LOCAL_KEY =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const dryRun = process.argv.includes('--dry-run');

function toThumbPath(portraitPath: string): string | null {
  if (!portraitPath.toLowerCase().endsWith('.jpg')) return null;
  return `${portraitPath.slice(0, -4)}-thumb.jpg`;
}

async function main() {
  const remoteUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const remoteKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';

  if (!dryRun) {
    if (!remoteUrl || !remoteKey) {
      throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running.');
    }
    const parsed = new URL(remoteUrl);
    if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
      throw new Error(
        'NEXT_PUBLIC_SUPABASE_URL must point to your remote Supabase project (staging or production), not localhost.',
      );
    }
  }

  const local = createClient(LOCAL_URL, LOCAL_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const remote = dryRun
    ? null
    : createClient(remoteUrl, remoteKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

  console.log(`Reading catalog from local Supabase (${LOCAL_URL})...`);

  const [saintsRes, prayersRes, novenasRes, dailyRes, standaloneRes, storageListRes] =
    await Promise.all([
      local.from('saints').select('*').order('feast_month').order('feast_day').order('slug'),
      local.from('saint_prayers').select('*').order('sort_order').order('slug'),
      local.from('saint_novenas').select('*'),
      local.from('daily_prayers').select('*').order('sort_order').order('slug'),
      local.from('standalone_novenas').select('*').order('sort_order').order('slug'),
      local.storage.from('saint-portraits').list('', { limit: 1000 }),
    ]);

  for (const [label, res] of [
    ['saints', saintsRes],
    ['saint_prayers', prayersRes],
    ['saint_novenas', novenasRes],
    ['daily_prayers', dailyRes],
    ['standalone_novenas', standaloneRes],
    ['storage', storageListRes],
  ] as const) {
    if (res.error) throw new Error(`Local ${label} read failed: ${res.error.message}`);
  }

  const saints = saintsRes.data ?? [];
  const saintPrayers = prayersRes.data ?? [];
  const saintNovenas = novenasRes.data ?? [];
  const dailyPrayers = dailyRes.data ?? [];
  const standaloneNovenas = standaloneRes.data ?? [];
  const localStorageNames = new Set((storageListRes.data ?? []).map((obj) => obj.name));

  const portraitFilesToCopy: string[] = [];
  for (const saint of saints) {
    if (saint.portrait_path && localStorageNames.has(saint.portrait_path)) {
      portraitFilesToCopy.push(saint.portrait_path);
      const thumb = toThumbPath(saint.portrait_path);
      if (thumb && localStorageNames.has(thumb)) {
        portraitFilesToCopy.push(thumb);
      }
    }
  }
  const uniquePortraitFiles = [...new Set(portraitFilesToCopy)];

  console.log(
    `Found locally: ${saints.length} saints, ${saintPrayers.length} saint prayers, ` +
      `${saintNovenas.length} saint novenas, ${dailyPrayers.length} daily prayers, ` +
      `${standaloneNovenas.length} standalone novenas, ${uniquePortraitFiles.length} referenced portrait files.`,
  );

  if (dryRun) {
    const missingPortraits = saints
      .filter((s) => s.portrait_path && !localStorageNames.has(s.portrait_path))
      .map((s) => `${s.slug} (${s.portrait_path})`);
    if (missingPortraits.length > 0) {
      console.warn('Warning: saints with portrait_path missing in local storage:', missingPortraits);
    }
    console.log('Dry run passed cleanly. Re-run without --dry-run to sync to target Supabase.');
    return;
  }

  if (!remote) return;

  let uploadedPortraits = 0;
  for (const fileName of uniquePortraitFiles) {
    const { data: blob, error: dlError } = await local.storage
      .from('saint-portraits')
      .download(fileName);
    if (dlError || !blob) {
      throw new Error(`Failed downloading local portrait ${fileName}: ${dlError?.message}`);
    }
    const buffer = Buffer.from(await blob.arrayBuffer());
    const { error: ulError } = await remote.storage.from('saint-portraits').upload(fileName, buffer, {
      contentType: 'image/jpeg',
      upsert: true,
      cacheControl: '31536000',
    });
    if (ulError) {
      throw new Error(`Failed uploading portrait ${fileName} to remote: ${ulError.message}`);
    }
    uploadedPortraits += 1;
    if (uploadedPortraits % 10 === 0 || uploadedPortraits === uniquePortraitFiles.length) {
      console.log(`Uploaded portraits: ${uploadedPortraits}/${uniquePortraitFiles.length}`);
    }
  }

  const localToRemoteSaintId = new Map<string, string>();
  for (const saint of saints) {
    const { id: localId, ...rawPayload } = saint;
    const payload = { ...rawPayload };
    delete payload.created_by;
    delete payload.updated_by;
    delete payload.created_at;
    delete payload.updated_at;

    const { data: saved, error } = await remote
      .from('saints')
      .upsert(payload, { onConflict: 'slug' })
      .select('id')
      .single();
    if (error || !saved) {
      throw new Error(`Failed upserting saint ${saint.slug}: ${error?.message}`);
    }
    localToRemoteSaintId.set(localId, saved.id);
  }
  console.log(`Upserted ${localToRemoteSaintId.size} saints.`);

  let prayerCount = 0;
  for (const prayer of saintPrayers) {
    const remoteSaintId = localToRemoteSaintId.get(prayer.saint_id);
    if (!remoteSaintId) continue;
    const rest = { ...prayer };
    delete rest.id;
    delete rest.created_at;
    delete rest.updated_at;

    const { error } = await remote
      .from('saint_prayers')
      .upsert({ ...rest, saint_id: remoteSaintId }, { onConflict: 'saint_id,slug' });
    if (error) {
      throw new Error(`Failed upserting saint_prayer ${prayer.slug}: ${error.message}`);
    }
    prayerCount += 1;
  }
  console.log(`Upserted ${prayerCount} saint prayers.`);

  let novenaCount = 0;
  for (const novena of saintNovenas) {
    const remoteSaintId = localToRemoteSaintId.get(novena.saint_id);
    if (!remoteSaintId) continue;
    const rest = { ...novena };
    delete rest.id;
    delete rest.created_at;
    delete rest.updated_at;

    const { error } = await remote
      .from('saint_novenas')
      .upsert({ ...rest, saint_id: remoteSaintId }, { onConflict: 'saint_id' });
    if (error) {
      throw new Error(`Failed upserting saint_novena for saint ${remoteSaintId}: ${error.message}`);
    }
    novenaCount += 1;
  }
  console.log(`Upserted ${novenaCount} saint novenas.`);

  for (const dp of dailyPrayers) {
    const payload = { ...dp };
    delete payload.id;
    delete payload.created_by;
    delete payload.updated_by;
    delete payload.created_at;
    delete payload.updated_at;

    const { error } = await remote.from('daily_prayers').upsert(payload, { onConflict: 'slug' });
    if (error) {
      throw new Error(`Failed upserting daily_prayer ${dp.slug}: ${error.message}`);
    }
  }
  console.log(`Upserted ${dailyPrayers.length} daily prayers.`);

  for (const sn of standaloneNovenas) {
    const payload = { ...sn };
    delete payload.id;
    delete payload.created_by;
    delete payload.updated_by;
    delete payload.created_at;
    delete payload.updated_at;

    const { error } = await remote
      .from('standalone_novenas')
      .upsert(payload, { onConflict: 'slug' });
    if (error) {
      throw new Error(`Failed upserting standalone_novena ${sn.slug}: ${error.message}`);
    }
  }
  console.log(`Upserted ${standaloneNovenas.length} standalone novenas.`);

  console.log(`Done! Synced local catalog & portraits cleanly to ${remoteUrl}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
