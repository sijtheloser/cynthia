import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '@/lib/supabase/database.types';

function loadEnvLocal() {
  for (const filename of ['.env.local', '.env']) {
    const full = path.join(process.cwd(), filename);
    if (!fs.existsSync(full)) continue;
    for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx <= 0) continue;
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

describe('Supabase PostgreSQL RLS & trigger security invariants', () => {
  let serviceClient: SupabaseClient<Database>;
  let anonClient: SupabaseClient<Database>;
  let adminClient: SupabaseClient<Database>;
  let userAClient: SupabaseClient<Database>;
  let userBClient: SupabaseClient<Database>;

  const createdUserIds: string[] = [];
  const createdSaintIds: string[] = [];
  const createdStandaloneNovenaIds: string[] = [];
  let publishedSaintId = '';
  let draftSaintId = '';
  let publishedStandaloneNovenaId = '';
  let draftStandaloneNovenaId = '';
  let publishedStandaloneSlug = '';
  let draftStandaloneSlug = '';

  async function createSignedInClient(email: string, role: 'user' | 'admin') {
    const password = `SaintlyTest!${Date.now()}Aa1`;
    const { data, error } = await serviceClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`Failed to create test user ${email}: ${error?.message}`);
    }
    createdUserIds.push(data.user.id);

    if (role === 'admin') {
      const { error: promoteErr } = await serviceClient
        .from('profiles')
        .update({ role: 'admin' })
        .eq('id', data.user.id);
      if (promoteErr) {
        throw new Error(`service_role failed to promote admin: ${promoteErr.message}`);
      }
    }

    const client = createClient<Database>(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signInErr } = await client.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken: 'XXXX.DUMMY.TOKEN.XXXX' },
    });
    if (signInErr) {
      throw new Error(`Failed test signInWithPassword for ${email}: ${signInErr.message}`);
    }
    return { client, userId: data.user.id };
  }

  beforeAll(async () => {
    if (!ANON_KEY || !SERVICE_ROLE_KEY) {
      throw new Error(
        'Missing NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY for RLS integration suite.',
      );
    }

    serviceClient = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anonClient = createClient<Database>(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const adminRes = await createSignedInClient(`admin-${suffix}@example.test`, 'admin');
    const userARes = await createSignedInClient(`usera-${suffix}@example.test`, 'user');
    const userBRes = await createSignedInClient(`userb-${suffix}@example.test`, 'user');

    adminClient = adminRes.client;
    userAClient = userARes.client;
    userBClient = userBRes.client;

    // Seed one published saint (with novena) and one draft saint for isolation tests
    const { data: pubData, error: pubErr } = await adminClient.rpc('admin_save_saint', {
      p_saint: {
        slug: `rls-pub-${suffix}`,
        name: 'Saint RLS Published',
        feastMonth: 5,
        feastDay: 12,
        portraitPath: '11111111-1111-4111-8111-111111111111.jpg',
        background: 'A published saint created solely for RLS integration testing.',
        life: ['Paragraph one of published test saint.'],
        status: 'published',
      },
      p_prayers: [],
      p_novena: {
        title: 'Test Novena',
        opening: ['Opening line.'],
        closing: ['Closing line.'],
        invocation: 'Pray for us.',
        days: Array.from({ length: 9 }, (_, i) => ({
          theme: `Day ${i + 1}`,
          text: `Reflection ${i + 1}`,
        })),
      },
    });
    if (pubErr || !pubData) throw new Error(`admin_save_saint pub failed: ${pubErr?.message}`);
    publishedSaintId = pubData.id;
    createdSaintIds.push(publishedSaintId);

    const { data: draftData, error: draftErr } = await adminClient.rpc('admin_save_saint', {
      p_saint: {
        slug: `rls-draft-${suffix}`,
        name: 'Saint RLS Draft',
        feastMonth: 5,
        feastDay: 13,
        portraitPath: null,
        background: '',
        life: [],
        status: 'draft',
      },
      p_prayers: [],
      p_novena: null,
    });
    if (draftErr || !draftData) throw new Error(`admin_save_saint draft failed: ${draftErr?.message}`);
    draftSaintId = draftData.id;
    createdSaintIds.push(draftSaintId);

    const sampleNovenaDays = Array.from({ length: 9 }, (_, i) => ({
      theme: `Standalone Day ${i + 1}`,
      text: `Reflection for standalone day ${i + 1}.`,
    }));

    const { data: pubStandalone, error: pubStandaloneErr } = await adminClient
      .from('standalone_novenas')
      .insert({
        slug: `rls-standalone-pub-${suffix}`,
        title: 'RLS Published Standalone Novena',
        subtitle: 'Published standalone subtitle',
        when_prayed: 'Any nine days.',
        opening: ['Opening line for RLS standalone novena.'],
        closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
        invocation: 'Lord, hear our prayer.',
        days: sampleNovenaDays,
        sort_order: 100,
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .select('id, slug')
      .single();
    if (pubStandaloneErr || !pubStandalone) {
      throw new Error(`standalone_novenas pub insert failed: ${pubStandaloneErr?.message}`);
    }
    publishedStandaloneNovenaId = pubStandalone.id;
    publishedStandaloneSlug = pubStandalone.slug;
    createdStandaloneNovenaIds.push(publishedStandaloneNovenaId);

    const { data: draftStandalone, error: draftStandaloneErr } = await adminClient
      .from('standalone_novenas')
      .insert({
        slug: `rls-standalone-draft-${suffix}`,
        title: 'RLS Draft Standalone Novena',
        subtitle: 'Draft standalone subtitle',
        when_prayed: 'Draft schedule.',
        opening: ['Draft opening line.'],
        closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
        invocation: 'Draft invocation.',
        days: sampleNovenaDays,
        sort_order: 101,
        status: 'draft',
      })
      .select('id, slug')
      .single();
    if (draftStandaloneErr || !draftStandalone) {
      throw new Error(`standalone_novenas draft insert failed: ${draftStandaloneErr?.message}`);
    }
    draftStandaloneNovenaId = draftStandalone.id;
    draftStandaloneSlug = draftStandalone.slug;
    createdStandaloneNovenaIds.push(draftStandaloneNovenaId);
  });

  afterAll(async () => {
    for (const id of createdStandaloneNovenaIds) {
      await serviceClient?.from('standalone_novenas').delete().eq('id', id);
    }
    for (const id of createdSaintIds) {
      await serviceClient?.from('saints').delete().eq('id', id);
    }
    for (const id of createdUserIds) {
      await serviceClient?.auth.admin.deleteUser(id);
    }
  });

  it('blocks anonymous access to saints, daily prayers, user tables, and portrait bucket listing', async () => {
    const { data: saintsData } = await anonClient.from('saints').select('id');
    expect(saintsData ?? []).toHaveLength(0);

    const { data: dpData } = await anonClient.from('daily_prayers').select('id');
    expect(dpData ?? []).toHaveLength(0);

    const { data: favData } = await anonClient.from('user_favourites').select('saint_id');
    expect(favData ?? []).toHaveLength(0);

    const { data: bucketList } = await anonClient.storage.from('saint-portraits').list();
    expect(bucketList ?? []).toHaveLength(0);
  });

  it('allows get_saint_og_preview on published saints only and skips drafts', async () => {
    const { data: pubRow } = await serviceClient.from('saints').select('slug').eq('id', publishedSaintId).single();
    const { data: draftRow } = await serviceClient.from('saints').select('slug').eq('id', draftSaintId).single();

    const { data: pubPreview } = await anonClient.rpc('get_saint_og_preview', { p_slug: pubRow!.slug });
    expect(pubPreview).toHaveLength(1);
    expect(pubPreview![0].name).toBe('Saint RLS Published');

    const { data: draftPreview } = await anonClient.rpc('get_saint_og_preview', { p_slug: draftRow!.slug });
    expect(draftPreview ?? []).toHaveLength(0);
  });

  it('prevents non-admin users from escalating profiles.role or password_configured via guard_profile_update while allowing name and preference updates', async () => {
    const { data: userA } = await userAClient.auth.getUser();
    const userAId = userA.user!.id;

    const { error: roleError } = await userAClient
      .from('profiles')
      .update({ role: 'admin' })
      .eq('id', userAId);
    expect(roleError).not.toBeNull();
    expect(roleError?.code).toBe('42501');

    const { error: passwordFlagError } = await userAClient
      .from('profiles')
      .update({ password_configured: true })
      .eq('id', userAId);
    expect(passwordFlagError).not.toBeNull();
    expect(passwordFlagError?.code).toBe('42501');

    const { error: allowedError } = await userAClient
      .from('profiles')
      .update({
        first_name: 'Maria',
        last_name: 'Santos',
        reader_step: 2,
        theme_pref: 'dark',
      })
      .eq('id', userAId);
    expect(allowedError).toBeNull();

    const { error: servicePasswordFlagError } = await serviceClient
      .from('profiles')
      .update({ password_configured: true })
      .eq('id', userAId);
    expect(servicePasswordFlagError).toBeNull();

    const { data: updatedProfile, error: readUpdatedError } = await serviceClient
      .from('profiles')
      .select('first_name, last_name, password_configured')
      .eq('id', userAId)
      .single();
    expect(readUpdatedError).toBeNull();
    expect(updatedProfile).toEqual({
      first_name: 'Maria',
      last_name: 'Santos',
      password_configured: true,
    });
  });

  it('prevents regular users from mutating saints or saving draft UUIDs and isolates private novena intentions', async () => {
    const { data: userA } = await userAClient.auth.getUser();
    const userAId = userA.user!.id;

    // Regular user cannot write to saints
    const { error: saintWriteErr } = await userAClient.from('saints').insert({
      slug: `illegal-${Date.now()}`,
      name: 'Unauthorized Saint',
      feast_month: 1,
      feast_day: 1,
    });
    expect(saintWriteErr).not.toBeNull();

    // Regular user cannot favourite a draft saint UUID
    const { error: draftFavErr } = await userAClient.from('user_favourites').insert({
      user_id: userAId,
      saint_id: draftSaintId,
    });
    expect(draftFavErr).not.toBeNull();

    // User A saves private novena intention on published saint
    const { error: novenaErr } = await userAClient.from('user_novena_progress').insert({
      user_id: userAId,
      saint_id: publishedSaintId,
      intention: 'Private prayer for family health',
    });
    expect(novenaErr).toBeNull();

    // User B cannot read User A's private intention
    const { data: userBRead } = await userBClient
      .from('user_novena_progress')
      .select('intention')
      .eq('saint_id', publishedSaintId);
    expect(userBRead ?? []).toHaveLength(0);
  });

  it('locks slug after publish in admin_save_saint while preserving original published_at', async () => {
    const { data: before } = await adminClient
      .from('saints')
      .select('slug, published_at')
      .eq('id', publishedSaintId)
      .single();

    const { error: slugChangeErr } = await adminClient.rpc('admin_save_saint', {
      p_saint: {
        id: publishedSaintId,
        slug: `${before!.slug}-renamed`,
        name: 'Saint RLS Published Edited',
        feastMonth: 5,
        feastDay: 12,
        portraitPath: '11111111-1111-4111-8111-111111111111.jpg',
        background: 'Updated background text that stays valid.',
        life: ['Updated paragraph.'],
        status: 'published',
      },
      p_prayers: [],
      p_novena: null,
    });
    expect(slugChangeErr).not.toBeNull();

    const { error: validEditErr } = await adminClient.rpc('admin_save_saint', {
      p_saint: {
        id: publishedSaintId,
        slug: before!.slug,
        name: 'Saint RLS Published Edited',
        feastMonth: 5,
        feastDay: 12,
        portraitPath: '11111111-1111-4111-8111-111111111111.jpg',
        background: 'Updated background text that stays valid.',
        life: ['Updated paragraph.'],
        status: 'published',
      },
      p_prayers: [],
      p_novena: null,
    });
    expect(validEditErr).toBeNull();

    const { data: after } = await adminClient
      .from('saints')
      .select('published_at')
      .eq('id', publishedSaintId)
      .single();
    expect(after?.published_at).toBe(before?.published_at);
  });

  it('enforces RLS on standalone_novenas, user_standalone_novena_progress, get_standalone_novena_og_preview, and optional-portrait publish', async () => {
    const { data: userA } = await userAClient.auth.getUser();
    const userAId = userA.user!.id;

    // 1. Anon cannot read standalone_novenas or user_standalone_novena_progress
    const { data: anonStandalone } = await anonClient.from('standalone_novenas').select('id');
    expect(anonStandalone ?? []).toHaveLength(0);

    const { data: anonStandaloneProgress } = await anonClient
      .from('user_standalone_novena_progress')
      .select('novena_id');
    expect(anonStandaloneProgress ?? []).toHaveLength(0);

    // 2. Non-admin user cannot insert, update, or delete standalone_novenas
    const { error: nonAdminInsertErr } = await userAClient.from('standalone_novenas').insert({
      slug: `illegal-novena-${Date.now()}`,
      title: 'Unauthorized Novena',
      opening: ['Opening.'],
      closing: ['Closing.'],
      invocation: 'Invocation.',
      days: Array.from({ length: 9 }, (_, i) => ({ theme: `D${i + 1}`, text: `T${i + 1}` })),
      status: 'draft',
    });
    expect(nonAdminInsertErr).not.toBeNull();

    await userAClient
      .from('standalone_novenas')
      .update({ title: 'Tampered Novena Title' })
      .eq('id', publishedStandaloneNovenaId);
    const { data: afterTamper } = await serviceClient
      .from('standalone_novenas')
      .select('title')
      .eq('id', publishedStandaloneNovenaId)
      .single();
    expect(afterTamper?.title).toBe('RLS Published Standalone Novena');

    await userAClient.from('standalone_novenas').delete().eq('id', publishedStandaloneNovenaId);
    const { data: afterDeleteAttempt } = await serviceClient
      .from('standalone_novenas')
      .select('id')
      .eq('id', publishedStandaloneNovenaId)
      .maybeSingle();
    expect(afterDeleteAttempt?.id).toBe(publishedStandaloneNovenaId);

    // 3. user_standalone_novena_progress rejects draft standalone novena UUIDs
    const { error: draftProgressErr } = await userAClient
      .from('user_standalone_novena_progress')
      .insert({
        user_id: userAId,
        novena_id: draftStandaloneNovenaId,
        intention: 'Should be rejected for draft novena',
      });
    expect(draftProgressErr).not.toBeNull();

    // 4. User A saves private intention on published standalone novena, isolated from User B
    const { error: pubProgressErr } = await userAClient
      .from('user_standalone_novena_progress')
      .insert({
        user_id: userAId,
        novena_id: publishedStandaloneNovenaId,
        intention: 'Private standalone novena intention for User A',
      });
    expect(pubProgressErr).toBeNull();

    const { data: userBStandaloneRead } = await userBClient
      .from('user_standalone_novena_progress')
      .select('intention')
      .eq('novena_id', publishedStandaloneNovenaId);
    expect(userBStandaloneRead ?? []).toHaveLength(0);

    // 5. get_standalone_novena_og_preview returns published metadata and skips drafts
    const { data: pubOg } = await anonClient.rpc('get_standalone_novena_og_preview', {
      p_slug: publishedStandaloneSlug,
    });
    expect(pubOg).toHaveLength(1);
    expect(pubOg![0]).toMatchObject({
      slug: publishedStandaloneSlug,
      title: 'RLS Published Standalone Novena',
      subtitle: 'Published standalone subtitle',
    });

    const { data: draftOg } = await anonClient.rpc('get_standalone_novena_og_preview', {
      p_slug: draftStandaloneSlug,
    });
    expect(draftOg ?? []).toHaveLength(0);

    // 6. Optional-portrait saint publish (portraitPath: null, status: 'published') succeeds in admin_save_saint
    const optionalPortraitSlug = `rls-no-portrait-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const { data: noPortraitData, error: noPortraitErr } = await adminClient.rpc('admin_save_saint', {
      p_saint: {
        slug: optionalPortraitSlug,
        name: 'Saint RLS Optional Portrait',
        feastMonth: 6,
        feastDay: 10,
        portraitPath: null,
        background: 'A published saint verifying optional portrait publishing with Marian monogram fallback.',
        life: ['Paragraph one of saint published without a portrait image.'],
        status: 'published',
      },
      p_prayers: [],
      p_novena: null,
    });
    expect(noPortraitErr).toBeNull();
    expect(noPortraitData?.id).toBeTruthy();
    if (noPortraitData?.id) {
      createdSaintIds.push(noPortraitData.id);
      const { data: savedSaint } = await serviceClient
        .from('saints')
        .select('status, portrait_path')
        .eq('id', noPortraitData.id)
        .single();
      expect(savedSaint).toEqual({
        status: 'published',
        portrait_path: null,
      });
    }
  });

  it('delivers and verifies a 6-digit email OTP via Mailpit and auto-creates a user profile', async () => {
    const otpEmail = `otp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`;
    const mailpitBaseUrl = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

    const { error: otpSendError } = await anonClient.auth.signInWithOtp({
      email: otpEmail,
      options: {
        shouldCreateUser: true,
        captchaToken: 'XXXX.DUMMY.TOKEN.XXXX',
        data: {
          first_name: 'Clara',
          last_name: 'Assisi',
        },
      },
    });
    expect(otpSendError).toBeNull();

    interface MailpitListResponse {
      messages?: Array<{
        ID: string;
        Subject?: string;
        To?: Array<{ Address?: string }>;
      }>;
    }

    interface MailpitDetailResponse {
      Subject?: string;
      HTML?: string;
      Text?: string;
    }

    let matchedMessageId: string | null = null;
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const listRes = await fetch(`${mailpitBaseUrl}/api/v1/messages`);
      expect(listRes.ok).toBe(true);
      const listJson = (await listRes.json()) as MailpitListResponse;
      const match = (listJson.messages ?? []).find((msg) =>
        (msg.To ?? []).some((recipient) => recipient.Address?.toLowerCase() === otpEmail),
      );
      if (match) {
        matchedMessageId = match.ID;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    expect(matchedMessageId).not.toBeNull();

    const detailRes = await fetch(`${mailpitBaseUrl}/api/v1/message/${matchedMessageId}`);
    expect(detailRes.ok).toBe(true);
    const detailJson = (await detailRes.json()) as MailpitDetailResponse;
    expect(detailJson.Subject).toBe('Your SAINTLY sign-in code');

    const htmlMatch = detailJson.HTML ? />\s*(\d{6})\s*<\/div>/.exec(detailJson.HTML) : null;
    const textMatch = detailJson.Text ? /\b(\d{6})\b/.exec(detailJson.Text) : null;
    const code = htmlMatch?.[1] ?? textMatch?.[1] ?? '';
    expect(code).toMatch(/^\d{6}$/);

    const otpClient = createClient<Database>(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: verifyData, error: verifyError } = await otpClient.auth.verifyOtp({
      email: otpEmail,
      token: code,
      type: 'email',
    });

    expect(verifyError).toBeNull();
    expect(verifyData.session).not.toBeNull();
    expect(verifyData.user).not.toBeNull();

    createdUserIds.push(verifyData.user!.id);

    const { data: profile, error: profileError } = await serviceClient
      .from('profiles')
      .select('email, role, first_name, last_name, display_name, password_configured')
      .eq('id', verifyData.user!.id)
      .single();

    expect(profileError).toBeNull();
    expect(profile?.email).toBe(otpEmail);
    expect(profile?.role).toBe('user');
    expect(profile?.first_name).toBe('Clara');
    expect(profile?.last_name).toBe('Assisi');
    expect(profile?.display_name).toBe('Clara Assisi');
    expect(profile?.password_configured).toBe(false);
  });

  it('defaults saints.portrait_has_thumb to false and restricts get_catalog_version() to published counts for authenticated/service_role', async () => {
    const { data: pubSaint, error: pubSaintErr } = await serviceClient
      .from('saints')
      .select('portrait_has_thumb')
      .eq('id', publishedSaintId)
      .single();
    expect(pubSaintErr).toBeNull();
    expect(pubSaint?.portrait_has_thumb).toBe(false);

    const { error: anonRpcErr } = await anonClient.rpc('get_catalog_version');
    expect(anonRpcErr).not.toBeNull();

    const { data: userVersionRows, error: userVersionErr } =
      await userAClient.rpc('get_catalog_version');
    expect(userVersionErr).toBeNull();
    expect(userVersionRows).toHaveLength(1);

    const { data: adminVersionRows, error: adminVersionErr } =
      await adminClient.rpc('get_catalog_version');
    expect(adminVersionErr).toBeNull();
    expect(adminVersionRows).toHaveLength(1);

    const userVersion = userVersionRows![0];
    const adminVersion = adminVersionRows![0];
    expect(userVersion.saints_count).toBeGreaterThanOrEqual(1);
    expect(userVersion.latest_updated_at).toBeTruthy();
    expect(userVersion).toEqual(adminVersion);

    await new Promise((resolve) => setTimeout(resolve, 25));

    const { error: draftUpdateErr } = await serviceClient
      .from('saints')
      .update({ subtitle: 'Updated draft subtitle for catalog version check' })
      .eq('id', draftSaintId);
    expect(draftUpdateErr).toBeNull();

    const { data: afterDraftRows, error: afterDraftErr } =
      await userAClient.rpc('get_catalog_version');
    expect(afterDraftErr).toBeNull();
    expect(afterDraftRows).toHaveLength(1);
    expect(afterDraftRows![0].saints_count).toBe(userVersion.saints_count);
    expect(afterDraftRows![0].saints_max_updated_at).toBe(userVersion.saints_max_updated_at);
  });
});
