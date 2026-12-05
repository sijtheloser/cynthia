import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import type { Database } from '@/lib/supabase/database.types';

const trackedUserIds = new Set<string>();
let envLoaded = false;

/**
 * Loads `.env.local` and `.env` once without overwriting existing process environment values.
 */
export function loadE2EEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  for (const filename of ['.env.local', '.env']) {
    const fullPath = path.join(process.cwd(), filename);
    if (!fs.existsSync(fullPath)) continue;

    const raw = fs.readFileSync(fullPath, 'utf8');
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
}

loadE2EEnv();

/**
 * Creates a non-persisted Supabase `service_role` client for E2E setup, verification, and cleanup.
 */
export function createServiceClient(): SupabaseClient<Database> {
  loadE2EEnv();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

  if (!serviceRoleKey) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY for E2E fixtures.');
  }

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface CreatedE2EUser {
  id: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: 'user' | 'admin';
}

/**
 * Creates a confirmed `@example.test` user with First/Last Name, password, and
 * `password_configured = true`, promoting to `admin` in `profiles` when requested.
 */
export async function createE2EUser(options?: {
  role?: 'user' | 'admin';
  prefix?: string;
  firstName?: string;
  lastName?: string;
  password?: string;
}): Promise<CreatedE2EUser> {
  const role = options?.role ?? 'user';
  const prefix = options?.prefix ?? 'e2e';
  const firstName = options?.firstName ?? 'Maria';
  const lastName = options?.lastName ?? 'Santos';
  const password = options?.password ?? 'SaintlyE2E123';
  const displayName = `${firstName} ${lastName}`.trim();

  const serviceClient = createServiceClient();
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `${prefix}-${uniqueSuffix}@example.test`;

  const { data, error } = await serviceClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      first_name: firstName,
      last_name: lastName,
      full_name: displayName,
    },
  });

  if (error || !data.user) {
    throw new Error(`Failed to create E2E user: ${error?.message ?? 'unknown error'}`);
  }

  trackedUserIds.add(data.user.id);

  const { error: profileError } = await serviceClient
    .from('profiles')
    .update({
      role,
      first_name: firstName,
      last_name: lastName,
      display_name: displayName,
      password_configured: true,
    })
    .eq('id', data.user.id);

  if (profileError) {
    throw new Error(`Failed to configure E2E profile: ${profileError.message}`);
  }

  return {
    id: data.user.id,
    email,
    password,
    firstName,
    lastName,
    role,
  };
}

/**
 * Registers an externally created user ID (for example from registration) for cleanup.
 */
export function trackE2EUserId(userId: string): void {
  trackedUserIds.add(userId);
}

/**
 * Deletes specified E2E user IDs (or all tracked user IDs when omitted) from Supabase Auth.
 */
export async function cleanupE2EUsers(userIds?: readonly string[]): Promise<void> {
  const serviceClient = createServiceClient();
  const targets = userIds ? [...userIds] : Array.from(trackedUserIds);

  for (const userId of targets) {
    if (!userId) continue;
    await serviceClient.auth.admin.deleteUser(userId).catch(() => undefined);
    trackedUserIds.delete(userId);
  }
}

/**
 * Generates an admin magic-link token hash and signs the Playwright page in via `/auth/callback`.
 */
export async function signInViaMagicLinkCallback(
  page: Page,
  email: string,
  nextPath = '/',
): Promise<void> {
  const serviceClient = createServiceClient();
  const { data, error } = await serviceClient.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });

  const hashedToken = data.properties?.hashed_token;
  if (error || !hashedToken) {
    throw new Error(`Failed to generate E2E magiclink: ${error?.message ?? 'missing hashed_token'}`);
  }

  const callbackUrl = `/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&type=email&next=${encodeURIComponent(nextPath)}`;
  await page.goto(callbackUrl);

  await page.waitForURL(
    (url) =>
      !url.pathname.startsWith('/auth/callback') &&
      !url.pathname.startsWith('/login') &&
      !url.pathname.startsWith('/register'),
  );
}

/**
 * Signs in via the real `/login` Email + Password UI (waiting for Turnstile test widget readiness).
 */
export async function signInWithPasswordViaUi(
  page: Page,
  email: string,
  password: string,
  nextPath?: string,
): Promise<void> {
  const targetUrl =
    nextPath && nextPath !== '/' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';
  await page.goto(targetUrl);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);

  const submitButton = page.getByRole('button', { name: 'Sign In', exact: true });
  await expect(submitButton).toBeEnabled({ timeout: 25_000 });
  await submitButton.click();

  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 25_000 });
}

interface MailpitListResponse {
  messages?: Array<{
    ID: string;
    Subject?: string;
    To?: Array<{ Address?: string }>;
  }>;
}

interface MailpitMessageResponse {
  Subject?: string;
  HTML?: string;
  Text?: string;
}

/**
 * Polls local Mailpit REST API until a matching 6-digit SAINTLY code email arrives,
 * returning both the code and the Mailpit message ID (so callers can ignore stale messages).
 */
export async function fetchLatestOtpWithIdFromMailpit(
  email: string,
  options?: { excludeMessageIds?: ReadonlySet<string> },
): Promise<{ code: string; messageId: string }> {
  loadE2EEnv();
  const mailpitBaseUrl = (process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324').replace(/\/+$/, '');
  const normalizedEmail = email.trim().toLowerCase();
  const excluded = options?.excludeMessageIds;

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const listResponse = await fetch(`${mailpitBaseUrl}/api/v1/messages`);
    if (listResponse.ok) {
      const listJson = (await listResponse.json()) as MailpitListResponse;
      const match = (listJson.messages ?? []).find(
        (msg) =>
          (!excluded || !excluded.has(msg.ID)) &&
          msg.Subject === 'Your SAINTLY sign-in code' &&
          (msg.To ?? []).some((recipient) => recipient.Address?.toLowerCase() === normalizedEmail),
      );

      if (match) {
        const detailResponse = await fetch(`${mailpitBaseUrl}/api/v1/message/${match.ID}`);
        if (detailResponse.ok) {
          const detailJson = (await detailResponse.json()) as MailpitMessageResponse;
          const htmlCode = detailJson.HTML ? />\s*(\d{6})\s*<\/div>/.exec(detailJson.HTML)?.[1] : null;
          const textCode = detailJson.Text ? /\b(\d{6})\b/.exec(detailJson.Text)?.[1] : null;
          const code = htmlCode ?? textCode ?? '';
          if (/^\d{6}$/.test(code)) {
            return { code, messageId: match.ID };
          }
        }
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error('Timed out waiting for 6-digit SAINTLY sign-in code in Mailpit.');
}

/**
 * Polls local Mailpit REST API until the latest 6-digit SAINTLY sign-in code email arrives.
 */
export async function fetchLatestOtpFromMailpit(
  email: string,
  options?: { excludeMessageIds?: ReadonlySet<string> },
): Promise<string> {
  const { code } = await fetchLatestOtpWithIdFromMailpit(email, options);
  return code;
}

/**
 * Builds a valid 480x600 portrait PNG buffer for admin image upload E2E checks.
 */
export async function createPortraitPngBuffer(): Promise<Buffer> {
  return sharp({
    create: {
      width: 480,
      height: 600,
      channels: 3,
      background: { r: 22, g: 58, b: 108 },
    },
  })
    .png()
    .toBuffer();
}
