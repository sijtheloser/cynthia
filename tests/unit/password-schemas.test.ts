// @vitest-environment node
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EmailInputSchema,
  evaluatePasswordChecklist,
  formatFullName,
  getUserInitials,
  PASSWORD_MAX_LENGTH,
  PasswordSchema,
  PasswordWithConfirmSchema,
  ProfileNamesSchema,
} from '@/lib/auth/password-schemas';
import {
  CLOUDFLARE_TEST_ALWAYS_PASS_SECRET,
  lookupProfileByEmail,
  verifyTurnstileToken,
  type ProfileEmailLookupResult,
} from '@/lib/auth/server-auth';
import type { Database } from '@/lib/supabase/database.types';

function createMockProfileLookupClient(result: {
  data: ProfileEmailLookupResult;
  error: { code?: string; message?: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));

  return {
    client: { from } as unknown as SupabaseClient<Database>,
    spies: { from, select, eq, maybeSingle },
  };
}

describe('password checklist and validation schemas', () => {
  it('evaluates all 4 password rules, allRulesMet, and passwordsMatch accurately', () => {
    expect(evaluatePasswordChecklist('')).toEqual({
      minLength: false,
      hasUppercase: false,
      hasLowercase: false,
      hasNumber: false,
      allRulesMet: false,
      passwordsMatch: false,
    });

    expect(evaluatePasswordChecklist('', '')).toEqual({
      minLength: false,
      hasUppercase: false,
      hasLowercase: false,
      hasNumber: false,
      allRulesMet: false,
      passwordsMatch: false,
    });

    expect(evaluatePasswordChecklist('Saint1a', 'Saint1a')).toEqual({
      minLength: false,
      hasUppercase: true,
      hasLowercase: true,
      hasNumber: true,
      allRulesMet: false,
      passwordsMatch: true,
    });

    expect(evaluatePasswordChecklist('saintly123', 'saintly123')).toEqual({
      minLength: true,
      hasUppercase: false,
      hasLowercase: true,
      hasNumber: true,
      allRulesMet: false,
      passwordsMatch: true,
    });

    expect(evaluatePasswordChecklist('SAINTLY123', 'SAINTLY123')).toEqual({
      minLength: true,
      hasUppercase: true,
      hasLowercase: false,
      hasNumber: true,
      allRulesMet: false,
      passwordsMatch: true,
    });

    expect(evaluatePasswordChecklist('SaintlyAbc', 'SaintlyAbc')).toEqual({
      minLength: true,
      hasUppercase: true,
      hasLowercase: true,
      hasNumber: false,
      allRulesMet: false,
      passwordsMatch: true,
    });

    expect(evaluatePasswordChecklist('Saintly123', 'Saintly124')).toEqual({
      minLength: true,
      hasUppercase: true,
      hasLowercase: true,
      hasNumber: true,
      allRulesMet: true,
      passwordsMatch: false,
    });

    expect(evaluatePasswordChecklist('Saintly123', 'Saintly123')).toEqual({
      minLength: true,
      hasUppercase: true,
      hasLowercase: true,
      hasNumber: true,
      allRulesMet: true,
      passwordsMatch: true,
    });
  });

  it('validates PasswordSchema and PasswordWithConfirmSchema without requiring special symbols', () => {
    expect(PasswordSchema.safeParse('Saintly123').success).toBe(true);
    expect(PasswordSchema.safeParse('Saint1a').success).toBe(false);
    expect(PasswordSchema.safeParse('saintly123').success).toBe(false);
    expect(PasswordSchema.safeParse('SAINTLY123').success).toBe(false);
    expect(PasswordSchema.safeParse('SaintlyAbc').success).toBe(false);
    expect(PasswordSchema.safeParse(`Aa1${'x'.repeat(PASSWORD_MAX_LENGTH)}`).success).toBe(false);

    expect(
      PasswordWithConfirmSchema.safeParse({
        password: 'Saintly123',
        confirmPassword: 'Saintly123',
      }).success,
    ).toBe(true);

    const mismatch = PasswordWithConfirmSchema.safeParse({
      password: 'Saintly123',
      confirmPassword: 'Saintly124',
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues[0]?.path).toEqual(['confirmPassword']);
      expect(mismatch.error.issues[0]?.message).toBe('Passwords do not match.');
    }
  });

  it('validates and trims ProfileNamesSchema and normalizes EmailInputSchema', () => {
    const validNames = ProfileNamesSchema.safeParse({
      firstName: '  Maria  ',
      lastName: '  Santos ',
    });
    expect(validNames.success).toBe(true);
    if (validNames.success) {
      expect(validNames.data).toEqual({ firstName: 'Maria', lastName: 'Santos' });
    }

    expect(ProfileNamesSchema.safeParse({ firstName: '   ', lastName: 'Santos' }).success).toBe(false);
    expect(
      ProfileNamesSchema.safeParse({ firstName: 'A'.repeat(61), lastName: 'Santos' }).success,
    ).toBe(false);

    const validEmail = EmailInputSchema.safeParse('  Maria.Santos@Example.COM  ');
    expect(validEmail.success).toBe(true);
    if (validEmail.success) {
      expect(validEmail.data).toBe('maria.santos@example.com');
    }

    expect(EmailInputSchema.safeParse('not-an-email').success).toBe(false);
    expect(EmailInputSchema.safeParse(`${'a'.repeat(250)}@example.com`).success).toBe(false);
  });

  it('formats full names and extracts Unicode-safe user initials', () => {
    expect(formatFullName('Maria', 'Santos')).toBe('Maria Santos');
    expect(formatFullName('  Thérèse ', ' Martin ')).toBe('Thérèse Martin');
    expect(formatFullName('Maria', '')).toBe('Maria');
    expect(formatFullName('', '', 'John Paul')).toBe('John Paul');
    expect(formatFullName(null, undefined, '   ')).toBe('');

    expect(getUserInitials('Maria', 'Santos')).toBe('MS');
    expect(getUserInitials('Thérèse', 'Martin')).toBe('TM');
    expect(getUserInitials('élodie', 'ávila')).toBe('ÉÁ');
    expect(getUserInitials('Maria', '')).toBe('M');
    expect(getUserInitials('', 'Santos')).toBe('S');
    expect(getUserInitials('', '', 'John Paul')).toBe('JP');
    expect(getUserInitials('', '', 'Augustine')).toBe('A');
    expect(getUserInitials('', '', '')).toBe('');
    expect(getUserInitials(null, undefined, null)).toBe('');
  });
});

describe('verifyTurnstileToken', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  it('fast-paths the Cloudflare always-pass test secret without calling fetch', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', CLOUDFLARE_TEST_ALWAYS_PASS_SECRET);
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const result = await verifyTurnstileToken('XXXX.DUMMY.TOKEN.XXXX');
    expect(result).toEqual({ ok: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects empty or missing tokens when a Turnstile secret is configured', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', CLOUDFLARE_TEST_ALWAYS_PASS_SECRET);

    expect(await verifyTurnstileToken('')).toEqual({
      ok: false,
      error: 'Please complete the security check and try again.',
    });
    expect(await verifyTurnstileToken('   ')).toEqual({
      ok: false,
      error: 'Please complete the security check and try again.',
    });
    expect(await verifyTurnstileToken(null)).toEqual({
      ok: false,
      error: 'Please complete the security check and try again.',
    });
  });

  it('allows non-production bypass and blocks production when TURNSTILE_SECRET_KEY is unset', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '');
    vi.stubEnv('NODE_ENV', 'test');
    expect(await verifyTurnstileToken('')).toEqual({ ok: true });

    vi.stubEnv('NODE_ENV', 'production');
    expect(await verifyTurnstileToken('token')).toEqual({
      ok: false,
      error: 'Security verification is unavailable right now.',
    });
  });

  it('verifies live tokens against Cloudflare siteverify and handles failure/network errors', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret-key');

    const okFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = okFetch as unknown as typeof fetch;

    const okResult = await verifyTurnstileToken('valid-token', '203.0.113.10');
    expect(okResult).toEqual({ ok: true });
    expect(okFetch).toHaveBeenCalledTimes(1);
    const [url, init] = okFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(init.method).toBe('POST');
    expect(init.body instanceof URLSearchParams).toBe(true);
    const params = init.body as URLSearchParams;
    expect(params.get('secret')).toBe('live-secret-key');
    expect(params.get('response')).toBe('valid-token');
    expect(params.get('remoteip')).toBe('203.0.113.10');

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;
    expect(await verifyTurnstileToken('expired-token')).toEqual({
      ok: false,
      error: 'Security verification expired or failed. Please try again.',
    });

    globalThis.fetch = vi.fn().mockRejectedValue(new Error('network timeout')) as unknown as typeof fetch;
    expect(await verifyTurnstileToken('any-token')).toEqual({
      ok: false,
      error: 'Security verification expired or failed. Please try again.',
    });
  });
});

describe('lookupProfileByEmail', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes email to lowercase and returns matching profile', async () => {
    const profile = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'maria.santos@example.com',
      first_name: 'Maria',
      last_name: 'Santos',
      role: 'user' as const,
      password_configured: true,
    };
    const { client, spies } = createMockProfileLookupClient({ data: profile, error: null });

    const res = await lookupProfileByEmail('  Maria.Santos@Example.COM  ', client);
    expect(res).toEqual({ ok: true, profile });
    expect(spies.from).toHaveBeenCalledWith('profiles');
    expect(spies.eq).toHaveBeenCalledWith('email', 'maria.santos@example.com');
  });

  it('returns null profile when email is not registered and rejects malformed input', async () => {
    const { client, spies } = createMockProfileLookupClient({ data: null, error: null });

    expect(await lookupProfileByEmail('missing@example.com', client)).toEqual({
      ok: true,
      profile: null,
    });

    const invalid = await lookupProfileByEmail('not-valid', client);
    expect(invalid.ok).toBe(false);
    expect(spies.from).toHaveBeenCalledTimes(1);
  });

  it('sanitizes database errors without leaking raw error details', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { client } = createMockProfileLookupClient({
      data: null,
      error: { code: '08006', message: 'internal connection failure details' },
    });

    const res = await lookupProfileByEmail('reader@example.com', client);
    expect(res).toEqual({
      ok: false,
      error: 'Could not verify account status. Please try again.',
    });
    expect(errorSpy).toHaveBeenCalledWith('lookupProfileByEmail failed', '08006');
  });
});
