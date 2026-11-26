import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { promoteVerifiedInitialAdmin } from '@/lib/auth/guards';
import { SEED_DAILY_PRAYERS, SEED_SAINTS } from '@/lib/saints/seed-data';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function main() {
  const root = process.cwd();
  loadEnvFile(path.join(root, '.env.local'));
  loadEnvFile(path.join(root, '.env'));

  const admin = createAdminSupabaseClient();
  const assetsDir = path.join(root, 'scripts', 'seed-assets');
  const nowIso = new Date().toISOString();

  for (const saint of SEED_SAINTS) {
    const assetPath = path.join(assetsDir, saint.assetFile);
    if (!fs.existsSync(assetPath)) {
      throw new Error(`Missing bundled portrait asset: ${assetPath}`);
    }

    const normalizedJpeg = await sharp(assetPath)
      .rotate()
      .resize({ width: 1200, height: 1500, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();

    const { error: uploadError } = await admin.storage
      .from('saint-portraits')
      .upload(saint.portraitPath, normalizedJpeg, {
        contentType: 'image/jpeg',
        upsert: true,
        cacheControl: '31536000',
      });

    if (uploadError) {
      throw new Error(`Storage upload failed for ${saint.slug}: ${uploadError.message}`);
    }

    const { data: existingSaint } = await admin
      .from('saints')
      .select('id, published_at')
      .eq('slug', saint.slug)
      .maybeSingle();

    const { data: savedSaint, error: saintError } = await admin
      .from('saints')
      .upsert(
        {
          slug: saint.slug,
          name: saint.name,
          subtitle: saint.subtitle,
          feast_month: saint.feastMonth,
          feast_day: saint.feastDay,
          rank: saint.rank,
          lived: saint.lived,
          patron_of: [...saint.patronOf],
          honours: saint.honours,
          teaser: saint.teaser,
          background: saint.background,
          life: [...saint.life],
          message_quote: saint.messageQuote,
          message_source: saint.messageSource,
          message_text: saint.messageText,
          portrait_path: saint.portraitPath,
          portrait_alt: saint.portraitAlt,
          portrait_credit: saint.portraitCredit,
          portrait_pos_x: saint.portraitPosX,
          portrait_pos_y: saint.portraitPosY,
          tint_primary: saint.tintPrimary,
          tint_secondary: saint.tintSecondary,
          source_url: saint.sourceUrl,
          status: 'published',
          published_at: existingSaint?.published_at ?? nowIso,
        },
        { onConflict: 'slug' },
      )
      .select('id')
      .single();

    if (saintError || !savedSaint) {
      throw new Error(`Saint upsert failed for ${saint.slug}: ${saintError?.message}`);
    }

    const { error: delPrayersError } = await admin
      .from('saint_prayers')
      .delete()
      .eq('saint_id', savedSaint.id);

    if (delPrayersError) {
      throw new Error(`Clearing prayers failed for ${saint.slug}: ${delPrayersError.message}`);
    }

    if (saint.prayers.length > 0) {
      const { error: insertPrayersError } = await admin.from('saint_prayers').insert(
        saint.prayers.map((prayer, index) => ({
          saint_id: savedSaint.id,
          slug: prayer.slug,
          title: prayer.title,
          kind: prayer.kind,
          note: prayer.note,
          text: [...prayer.text],
          sort_order: index,
        })),
      );

      if (insertPrayersError) {
        throw new Error(`Inserting prayers failed for ${saint.slug}: ${insertPrayersError.message}`);
      }
    }

    const { error: novenaError } = await admin.from('saint_novenas').upsert(
      {
        saint_id: savedSaint.id,
        title: saint.novena.title,
        when_prayed: saint.novena.whenPrayed,
        opening: [...saint.novena.opening],
        closing: [...saint.novena.closing],
        invocation: saint.novena.invocation,
        days: saint.novena.days,
      },
      { onConflict: 'saint_id' },
    );

    if (novenaError) {
      throw new Error(`Novena upsert failed for ${saint.slug}: ${novenaError.message}`);
    }
  }

  for (const prayer of SEED_DAILY_PRAYERS) {
    const { data: existingPrayer } = await admin
      .from('daily_prayers')
      .select('published_at')
      .eq('slug', prayer.slug)
      .maybeSingle();

    const { error: dpError } = await admin.from('daily_prayers').upsert(
      {
        slug: prayer.slug,
        title: prayer.title,
        category: prayer.category,
        kind: prayer.kind,
        note: prayer.note,
        text: [...prayer.text],
        sort_order: prayer.sortOrder,
        status: 'published',
        published_at: existingPrayer?.published_at ?? nowIso,
      },
      { onConflict: 'slug' },
    );

    if (dpError) {
      throw new Error(`Daily prayer upsert failed for ${prayer.slug}: ${dpError.message}`);
    }
  }

  const { data: usersPage } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  let promotedCount = 0;
  for (const user of usersPage?.users ?? []) {
    if (await promoteVerifiedInitialAdmin(user, admin)) {
      promotedCount += 1;
    }
  }

  console.log(
    `Seeded ${SEED_SAINTS.length} saints, ${SEED_DAILY_PRAYERS.length} daily prayers, and promoted ${promotedCount} verified admin user(s).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
