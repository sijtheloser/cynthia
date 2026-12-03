import type { SupabaseClient } from '@supabase/supabase-js';
import { EmailInputSchema } from '@/lib/auth/password-schemas';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/database.types';

export const CLOUDFLARE_TEST_ALWAYS_PASS_SECRET = '1x0000000000000000000000000000000AA';

export type TurnstileVerifyResult = { ok: true } | { ok: false; error: string };

export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string | null,
): Promise<TurnstileVerifyResult> {
  if (typeof window !== 'undefined') {
    throw new Error('verifyTurnstileToken must only run on the server');
  }

  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim() ?? '';
  if (!secretKey) {
    if (process.env.NODE_ENV !== 'production') {
      return { ok: true };
    }
    return { ok: false, error: 'Security verification is unavailable right now.' };
  }

  const trimmedToken = token?.trim() ?? '';
  if (!trimmedToken) {
    return { ok: false, error: 'Please complete the security check and try again.' };
  }

  if (secretKey === CLOUDFLARE_TEST_ALWAYS_PASS_SECRET) {
    return { ok: true };
  }

  const body = new URLSearchParams({
    secret: secretKey,
    response: trimmedToken,
  });
  const trimmedIp = remoteIp?.trim();
  if (trimmedIp) {
    body.set('remoteip', trimmedIp);
  }

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      return { ok: false, error: 'Security verification expired or failed. Please try again.' };
    }

    const payload = (await response.json()) as { success?: boolean };
    if (payload.success === true) {
      return { ok: true };
    }

    return { ok: false, error: 'Security verification expired or failed. Please try again.' };
  } catch {
    return { ok: false, error: 'Security verification expired or failed. Please try again.' };
  }
}

export type ProfileEmailLookupResult = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: 'user' | 'admin';
  password_configured: boolean;
} | null;

export async function lookupProfileByEmail(
  rawEmail: string,
  adminClient?: SupabaseClient<Database>,
): Promise<{ ok: true; profile: ProfileEmailLookupResult } | { ok: false; error: string }> {
  if (typeof window !== 'undefined') {
    throw new Error('lookupProfileByEmail must only run on the server');
  }

  const parsed = EmailInputSchema.safeParse(rawEmail);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please enter a valid email address.',
    };
  }

  const normalizedEmail = parsed.data;
  const client = adminClient ?? createAdminSupabaseClient();

  const { data, error } = await client
    .from('profiles')
    .select('id, email, first_name, last_name, role, password_configured')
    .eq('email', normalizedEmail)
    .maybeSingle();

  if (error) {
    console.error('lookupProfileByEmail failed', error.code);
    return { ok: false, error: 'Could not verify account status. Please try again.' };
  }

  return { ok: true, profile: data ?? null };
}
