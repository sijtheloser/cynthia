import fs from 'node:fs';
import path from 'node:path';
import { promoteVerifiedInitialAdmin } from '@/lib/auth/guards';
import { toPortraitThumbPath } from '@/lib/saints/format';
import {
  CURATED_SAINT_NOVENAS,
  CURATED_SAINT_PRAYERS,
  SEED_STANDALONE_NOVENAS,
  mergeCuratedSaintPrayers,
} from '@/lib/saints/novena-seed-data';
import { SEED_DAILY_PRAYERS, SEED_SAINTS } from '@/lib/saints/seed-data';
import { normalizePortraitBuffer } from '@/lib/saints/tint';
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

type AdminClient = ReturnType<typeof createAdminSupabaseClient>;

function isLocalSupabaseUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

const LOCAL_DEMO_PASSWORD = 'SaintlyDemo123';

async function ensureLocalDemoUser(
  admin: AdminClient,
  email: string,
  firstName: string,
  lastName: string,
  role: 'admin' | 'user',
): Promise<string> {
  const { data: usersPage, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) {
    throw new Error(`Listing users failed while seeding ${email}: ${listError.message}`);
  }

  const displayName = `${firstName} ${lastName}`;
  const metadata = {
    first_name: firstName,
    last_name: lastName,
    full_name: displayName,
  };

  let userId = usersPage.users.find((u) => u.email?.toLowerCase() === email)?.id;
  if (!userId) {
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password: LOCAL_DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: metadata,
    });
    if (createError || !created.user) {
      throw new Error(`Creating local demo user ${email} failed: ${createError?.message}`);
    }
    userId = created.user.id;
  } else {
    const { error: updateAuthError } = await admin.auth.admin.updateUserById(userId, {
      password: LOCAL_DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: metadata,
    });
    if (updateAuthError) {
      throw new Error(`Updating local demo user ${email} failed: ${updateAuthError.message}`);
    }
  }

  const { error: profileError } = await admin
    .from('profiles')
    .update({
      role,
      first_name: firstName,
      last_name: lastName,
      display_name: displayName,
      password_configured: true,
    })
    .eq('id', userId);
  if (profileError) {
    throw new Error(`Updating demo profile for ${email} failed: ${profileError.message}`);
  }

  return userId;
}

async function seedLocalDummyAccounts(admin: AdminClient): Promise<void> {
  const adminId = await ensureLocalDemoUser(admin, 'admin@saintly.app', 'Maria', 'Santos', 'admin');
  const readerId = await ensureLocalDemoUser(admin, 'reader@saintly.app', 'Joseph', 'Tan', 'user');

  const { data: saintRows, error: saintLookupError } = await admin
    .from('saints')
    .select('id, slug')
    .in('slug', ['joseph', 'therese', 'francis'])
    .eq('status', 'published');

  if (saintLookupError) {
    throw new Error(`Looking up seeded saints for demo accounts failed: ${saintLookupError.message}`);
  }

  const saintIdBySlug = new Map((saintRows ?? []).map((row) => [row.slug, row.id]));
  const josephId = saintIdBySlug.get('joseph');
  const thereseId = saintIdBySlug.get('therese');
  const francisId = saintIdBySlug.get('francis');

  const favouriteSeeds: Array<{ user_id: string; saint_id: string }> = [];
  if (josephId) favouriteSeeds.push({ user_id: adminId, saint_id: josephId });
  if (thereseId) favouriteSeeds.push({ user_id: adminId, saint_id: thereseId });
  if (francisId) favouriteSeeds.push({ user_id: readerId, saint_id: francisId });

  if (favouriteSeeds.length > 0) {
    const { error: favError } = await admin
      .from('user_favourites')
      .upsert(favouriteSeeds, { onConflict: 'user_id,saint_id', ignoreDuplicates: true });
    if (favError) {
      throw new Error(`Seeding demo favourites failed: ${favError.message}`);
    }
  }

  if (josephId) {
    const { error: novenaError } = await admin
      .from('user_novena_progress')
      .upsert(
        {
          user_id: adminId,
          saint_id: josephId,
          completed_days: [true, true, false, false, false, false, false, false, false],
          intention: "For our family's peace and good health",
        },
        { onConflict: 'user_id,saint_id', ignoreDuplicates: true },
      );
    if (novenaError) {
      throw new Error(`Seeding demo novena progress failed: ${novenaError.message}`);
    }
  }

  console.log(
    'Local demo accounts ready: admin@saintly.app (Maria Santos, admin), reader@saintly.app (Joseph Tan, user) — password configured for local dev only.',
  );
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

    const assetBuffer = fs.readFileSync(assetPath);
    const normalized = await normalizePortraitBuffer(assetBuffer);
    const thumbPath = toPortraitThumbPath(saint.portraitPath);

    const { error: uploadError } = await admin.storage
      .from('saint-portraits')
      .upload(saint.portraitPath, normalized.jpegBuffer, {
        contentType: 'image/jpeg',
        upsert: true,
        cacheControl: '31536000',
      });

    if (uploadError) {
      throw new Error(`Storage upload failed for ${saint.slug}: ${uploadError.message}`);
    }

    if (thumbPath) {
      const { error: thumbUploadError } = await admin.storage
        .from('saint-portraits')
        .upload(thumbPath, normalized.thumbBuffer, {
          contentType: 'image/jpeg',
          upsert: true,
          cacheControl: '31536000',
        });

      if (thumbUploadError) {
        throw new Error(
          `Thumbnail storage upload failed for ${saint.slug}: ${thumbUploadError.message}`,
        );
      }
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
          portrait_has_thumb: Boolean(thumbPath),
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

    const mergedPrayers = mergeCuratedSaintPrayers(
      saint.prayers,
      CURATED_SAINT_PRAYERS[saint.slug],
    );

    if (mergedPrayers.length > 0) {
      const { error: upsertPrayersError } = await admin.from('saint_prayers').upsert(
        mergedPrayers.map((prayer, index) => ({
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

      if (upsertPrayersError) {
        throw new Error(`Upserting prayers failed for ${saint.slug}: ${upsertPrayersError.message}`);
      }
    }

    const novena = CURATED_SAINT_NOVENAS[saint.slug] ?? saint.novena;

    // Upsert saint_novenas in-place on saint_id so user_novena_progress is never wiped
    const { error: novenaError } = await admin.from('saint_novenas').upsert(
      {
        saint_id: savedSaint.id,
        title: novena.title,
        when_prayed: novena.whenPrayed,
        opening: [...novena.opening],
        closing: [...novena.closing],
        invocation: novena.invocation,
        days: novena.days,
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

  // Upsert standalone_novenas in-place on slug so user_standalone_novena_progress is never wiped
  for (const novena of SEED_STANDALONE_NOVENAS) {
    const { data: existingStandaloneNovena } = await admin
      .from('standalone_novenas')
      .select('published_at')
      .eq('slug', novena.slug)
      .maybeSingle();

    const { error: standaloneError } = await admin.from('standalone_novenas').upsert(
      {
        slug: novena.slug,
        title: novena.title,
        subtitle: novena.subtitle,
        when_prayed: novena.whenPrayed,
        opening: [...novena.opening],
        closing: [...novena.closing],
        invocation: novena.invocation,
        days: novena.days,
        sort_order: novena.sortOrder,
        status: 'published',
        published_at: existingStandaloneNovena?.published_at ?? nowIso,
      },
      { onConflict: 'slug' },
    );

    if (standaloneError) {
      throw new Error(
        `Standalone novena upsert failed for ${novena.slug}: ${standaloneError.message}`,
      );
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
    `Seeded ${SEED_SAINTS.length} saints, ${SEED_DAILY_PRAYERS.length} daily prayers, ${SEED_STANDALONE_NOVENAS.length} standalone novenas, and promoted ${promotedCount} verified admin user(s).`,
  );

  if (isLocalSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    await seedLocalDummyAccounts(admin);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
