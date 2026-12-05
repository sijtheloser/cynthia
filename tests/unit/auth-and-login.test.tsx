import '@testing-library/jest-dom/vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  completePasswordResetAction,
  requestPasswordResetCodeAction,
  verifyPasswordResetCodeAction,
} from '@/app/(auth)/forgot-password/actions';
import { loginWithPasswordAction } from '@/app/(auth)/login/actions';
import { GET as authCallbackGet } from '@/app/auth/callback/route';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { LoginForm } from '@/components/auth/LoginForm';
import type { Database } from '@/lib/supabase/database.types';

const mocks = vi.hoisted(() => ({
  routerReplace: vi.fn(),
  routerRefresh: vi.fn(),
  revalidatePath: vi.fn(),
  getCurrentUser: vi.fn(),
  promoteVerifiedInitialAdmin: vi.fn(),
  lookupProfileByEmail: vi.fn(),
  verifyTurnstileToken: vi.fn(),
  createServerSupabaseClient: vi.fn(),
  createAdminSupabaseClient: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: mocks.routerReplace,
    refresh: mocks.routerRefresh,
  }),
}));

vi.mock('next/cache', () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock('@/lib/auth/guards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/guards')>();
  return {
    ...actual,
    getCurrentUser: mocks.getCurrentUser,
    promoteVerifiedInitialAdmin: mocks.promoteVerifiedInitialAdmin,
  };
});

vi.mock('@/lib/auth/server-auth', () => ({
  lookupProfileByEmail: mocks.lookupProfileByEmail,
  verifyTurnstileToken: mocks.verifyTurnstileToken,
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabaseClient: mocks.createAdminSupabaseClient,
}));

function createMockServerSupabase(overrides?: {
  signInWithPassword?: ReturnType<typeof vi.fn>;
  signInWithOtp?: ReturnType<typeof vi.fn>;
  verifyOtp?: ReturnType<typeof vi.fn>;
  exchangeCodeForSession?: ReturnType<typeof vi.fn>;
  getUser?: ReturnType<typeof vi.fn>;
  updateUser?: ReturnType<typeof vi.fn>;
  profile?: { password_configured: boolean } | null;
}) {
  const signInWithPassword =
    overrides?.signInWithPassword ?? vi.fn().mockResolvedValue({ data: {}, error: null });
  const signInWithOtp =
    overrides?.signInWithOtp ?? vi.fn().mockResolvedValue({ data: {}, error: null });
  const verifyOtp = overrides?.verifyOtp ?? vi.fn().mockResolvedValue({ data: {}, error: null });
  const exchangeCodeForSession =
    overrides?.exchangeCodeForSession ?? vi.fn().mockResolvedValue({ data: {}, error: null });
  const updateUser =
    overrides?.updateUser ?? vi.fn().mockResolvedValue({ data: { user: {} }, error: null });
  const getUser =
    overrides?.getUser ??
    vi.fn().mockResolvedValue({
      data: {
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'maria@example.com',
          email_confirmed_at: '2026-04-12T10:00:00.000Z',
        },
      },
      error: null,
    });

  const maybeSingle = vi.fn().mockResolvedValue({
    data: overrides && 'profile' in overrides ? overrides.profile : { password_configured: true },
    error: null,
  });
  const selectEq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq: selectEq }));
  const from = vi.fn(() => ({ select }));

  return {
    client: {
      auth: {
        signInWithPassword,
        signInWithOtp,
        verifyOtp,
        exchangeCodeForSession,
        getUser,
        updateUser,
      },
      from,
    },
    spies: {
      signInWithPassword,
      signInWithOtp,
      verifyOtp,
      exchangeCodeForSession,
      getUser,
      updateUser,
      from,
      select,
      selectEq,
      maybeSingle,
    },
  };
}

function createMockAdminSupabase(options?: {
  updateUserError?: { code?: string; status?: number } | null;
  profileUpdateError?: { code?: string } | null;
}) {
  const updateEq = vi.fn().mockResolvedValue({
    error: options?.profileUpdateError ?? null,
  });
  const update = vi.fn(() => ({ eq: updateEq }));
  const from = vi.fn(() => ({ update }));
  const updateUserById = vi.fn().mockResolvedValue({
    data: { user: { id: '11111111-1111-4111-8111-111111111111' } },
    error: options?.updateUserError ?? null,
  });

  return {
    client: {
      from,
      auth: {
        admin: {
          updateUserById,
        },
      },
    },
    spies: {
      from,
      update,
      updateEq,
      updateUserById,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('TURNSTILE_SECRET_KEY', '');
  vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
  mocks.verifyTurnstileToken.mockResolvedValue({ ok: true });
  mocks.promoteVerifiedInitialAdmin.mockResolvedValue(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('auth guards & admin bootstrap', () => {
  const originalEnv = process.env.INITIAL_ADMIN_EMAILS;

  afterEach(() => {
    process.env.INITIAL_ADMIN_EMAILS = originalEnv;
  });

  it('parses INITIAL_ADMIN_EMAILS with trimming and case normalization', async () => {
    const { parseInitialAdminEmails } = await vi.importActual<typeof import('@/lib/auth/guards')>(
      '@/lib/auth/guards',
    );
    const parsed = parseInitialAdminEmails(' Aunt@Example.com , ,DEV@example.org ');
    expect(parsed.has('aunt@example.com')).toBe(true);
    expect(parsed.has('dev@example.org')).toBe(true);
    expect(parsed.size).toBe(2);
  });

  it('detects embedded WhatsApp/Messenger/Instagram WebViews accurately', async () => {
    const { isEmbeddedWebView } = await vi.importActual<typeof import('@/lib/auth/guards')>(
      '@/lib/auth/guards',
    );
    expect(
      isEmbeddedWebView('Mozilla/5.0 (iPhone) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/420.0]'),
    ).toBe(true);
    expect(isEmbeddedWebView('Mozilla/5.0 Instagram 302.0.0.23')).toBe(true);
    expect(
      isEmbeddedWebView(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
      ),
    ).toBe(false);
  });

  it('promotes only confirmed allowlisted users idempotently', async () => {
    const { promoteVerifiedInitialAdmin } = await vi.importActual<
      typeof import('@/lib/auth/guards')
    >('@/lib/auth/guards');
    process.env.INITIAL_ADMIN_EMAILS = 'curator@example.com';

    const updateEqRole = vi.fn().mockResolvedValue({ error: null });
    const updateEqId = vi.fn(() => ({ eq: updateEqRole }));
    const updateFn = vi.fn(() => ({ eq: updateEqId }));

    let currentRole: 'user' | 'admin' = 'user';
    const maybeSingle = vi.fn(async () => ({ data: { role: currentRole }, error: null }));
    const selectEq = vi.fn(() => ({ maybeSingle }));
    const selectFn = vi.fn(() => ({ eq: selectEq }));

    const fakeAdminClient = {
      from: vi.fn(() => ({
        select: selectFn,
        update: updateFn,
      })),
    } as unknown as SupabaseClient<Database>;

    expect(
      await promoteVerifiedInitialAdmin(
        { id: 'u1', email: 'curator@example.com', email_confirmed_at: undefined },
        fakeAdminClient,
      ),
    ).toBe(false);
    expect(updateFn).not.toHaveBeenCalled();

    expect(
      await promoteVerifiedInitialAdmin(
        { id: 'u2', email: 'relative@example.com', email_confirmed_at: '2026-11-26T00:00:00Z' },
        fakeAdminClient,
      ),
    ).toBe(false);
    expect(updateFn).not.toHaveBeenCalled();

    expect(
      await promoteVerifiedInitialAdmin(
        { id: 'u1', email: 'CURATOR@example.com', email_confirmed_at: '2026-11-26T00:00:00Z' },
        fakeAdminClient,
      ),
    ).toBe(true);
    expect(updateFn).toHaveBeenCalledWith({ role: 'admin' });

    currentRole = 'admin';
    expect(
      await promoteVerifiedInitialAdmin(
        { id: 'u1', email: 'curator@example.com', email_confirmed_at: '2026-11-26T00:00:00Z' },
        fakeAdminClient,
      ),
    ).toBe(false);
  });
});

describe('loginWithPasswordAction', () => {
  it('validates input with Zod and requires Turnstile token when configured before querying DB', async () => {
    const invalidEmail = await loginWithPasswordAction({
      email: 'not-an-email',
      password: 'Password1',
    });
    expect(invalidEmail.ok).toBe(false);
    if (!invalidEmail.ok) {
      expect(invalidEmail.code).toBe('INVALID_INPUT');
    }
    expect(mocks.lookupProfileByEmail).not.toHaveBeenCalled();

    const emptyPassword = await loginWithPasswordAction({
      email: 'maria@example.com',
      password: '',
    });
    expect(emptyPassword).toEqual({
      ok: false,
      code: 'INVALID_INPUT',
      error: 'Please enter your password.',
    });
    expect(mocks.lookupProfileByEmail).not.toHaveBeenCalled();

    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    const missingToken = await loginWithPasswordAction({
      email: 'maria@example.com',
      password: 'Password1',
      captchaToken: '   ',
    });
    expect(missingToken).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Please complete the security check and try again.',
    });
    expect(mocks.lookupProfileByEmail).not.toHaveBeenCalled();
  });

  it('verifies Turnstile once on ACCOUNT_NOT_FOUND without calling signInWithPassword', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    const { client, spies } = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(client);
    mocks.lookupProfileByEmail.mockResolvedValue({ ok: true, profile: null });

    mocks.verifyTurnstileToken.mockResolvedValueOnce({ ok: true });
    const notFound = await loginWithPasswordAction({
      email: 'NewPerson@Example.com',
      password: 'Password1',
      captchaToken: 'single-use-token',
    });

    expect(notFound).toEqual({
      ok: false,
      code: 'ACCOUNT_NOT_FOUND',
      email: 'newperson@example.com',
      error: "We couldn't find an account with this email. Create an account first to get started.",
    });
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledTimes(1);
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledWith('single-use-token');
    expect(spies.signInWithPassword).not.toHaveBeenCalled();

    mocks.verifyTurnstileToken.mockResolvedValueOnce({
      ok: false,
      error: 'Security verification expired or failed. Please try again.',
    });
    const failedCaptcha = await loginWithPasswordAction({
      email: 'newperson@example.com',
      password: 'Password1',
      captchaToken: 'bad-token',
    });
    expect(failedCaptcha).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Security verification expired or failed. Please try again.',
    });
  });

  it('verifies Turnstile once on REGISTRATION_INCOMPLETE without calling signInWithPassword', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    const { client, spies } = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(client);
    mocks.lookupProfileByEmail.mockResolvedValue({
      ok: true,
      profile: {
        id: '22222222-2222-4222-8222-222222222222',
        email: 'unfinished@example.com',
        first_name: 'Paul',
        last_name: 'Cruz',
        role: 'user',
        password_configured: false,
      },
    });

    mocks.verifyTurnstileToken.mockResolvedValueOnce({ ok: true });
    const incomplete = await loginWithPasswordAction({
      email: 'Unfinished@Example.com',
      password: 'Password1',
      captchaToken: 'token-incomplete',
    });

    expect(incomplete).toEqual({
      ok: false,
      code: 'REGISTRATION_INCOMPLETE',
      email: 'unfinished@example.com',
      error:
        'Your account setup is not finished yet. Continue registration to verify your email and choose a password.',
    });
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledTimes(1);
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledWith('token-incomplete');
    expect(spies.signInWithPassword).not.toHaveBeenCalled();

    mocks.verifyTurnstileToken.mockResolvedValueOnce({
      ok: false,
      error: 'Security verification expired or failed. Please try again.',
    });
    const failedCaptcha = await loginWithPasswordAction({
      email: 'unfinished@example.com',
      password: 'Password1',
      captchaToken: 'bad-token',
    });
    expect(failedCaptcha).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Security verification expired or failed. Please try again.',
    });
  });

  it('passes single-use captchaToken directly to signInWithPassword for configured accounts and maps errors cleanly', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    mocks.lookupProfileByEmail.mockResolvedValue({
      ok: true,
      profile: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'maria@example.com',
        first_name: 'Maria',
        last_name: 'Santos',
        role: 'user',
        password_configured: true,
      },
    });

    const wrongPw = createMockServerSupabase({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: {},
        error: { code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(wrongPw.client);
    expect(
      await loginWithPasswordAction({
        email: 'Maria@Example.com',
        password: 'WrongPassword1',
        captchaToken: 'tok-1',
      }),
    ).toEqual({
      ok: false,
      code: 'INVALID_PASSWORD',
      error: 'Incorrect password. Please try again or reset your password.',
    });
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
    expect(wrongPw.spies.signInWithPassword).toHaveBeenCalledWith({
      email: 'maria@example.com',
      password: 'WrongPassword1',
      options: { captchaToken: 'tok-1' },
    });

    const unconfirmed = createMockServerSupabase({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: {},
        error: { code: 'email_not_confirmed', message: 'Email not confirmed', status: 400 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(unconfirmed.client);
    expect(
      await loginWithPasswordAction({
        email: 'maria@example.com',
        password: 'Password1',
        captchaToken: 'tok-2',
      }),
    ).toEqual({
      ok: false,
      code: 'REGISTRATION_INCOMPLETE',
      email: 'maria@example.com',
      error: 'Please verify your email address to finish setting up your account.',
    });

    const captchaErr = createMockServerSupabase({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: {},
        error: { message: 'captcha verification process failed', status: 400 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(captchaErr.client);
    expect(
      await loginWithPasswordAction({
        email: 'maria@example.com',
        password: 'Password1',
        captchaToken: 'tok-3',
      }),
    ).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Security verification expired or failed. Please try again.',
    });

    const rateLimited = createMockServerSupabase({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: {},
        error: { message: 'Too many requests', status: 429 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(rateLimited.client);
    expect(
      await loginWithPasswordAction({
        email: 'maria@example.com',
        password: 'Password1',
        captchaToken: 'tok-4',
      }),
    ).toEqual({
      ok: false,
      code: 'RATE_LIMITED',
      error: 'Too many sign-in attempts. Please wait a moment and try again.',
    });
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
  });

  it('signs in configured accounts, verifies getUser, promotes admin, revalidates paths, and sanitizes nextPath', async () => {
    mocks.lookupProfileByEmail.mockResolvedValue({
      ok: true,
      profile: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'maria@example.com',
        first_name: 'Maria',
        last_name: 'Santos',
        role: 'user',
        password_configured: true,
      },
    });

    const verifiedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'maria@example.com',
      email_confirmed_at: '2026-04-12T10:00:00.000Z',
    };
    const okLogin = createMockServerSupabase({
      getUser: vi.fn().mockResolvedValue({ data: { user: verifiedUser }, error: null }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(okLogin.client);

    const res = await loginWithPasswordAction({
      email: 'Maria@Example.com',
      password: 'Password1',
      nextPath: '/saints/joseph?date=2026-03-19',
    });

    expect(res).toEqual({ ok: true, redirectTo: '/saints/joseph?date=2026-03-19' });
    expect(okLogin.spies.getUser).toHaveBeenCalledTimes(1);
    expect(mocks.promoteVerifiedInitialAdmin).toHaveBeenCalledWith(verifiedUser);
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/account');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/saints/joseph');

    const unsafeLogin = createMockServerSupabase({
      getUser: vi.fn().mockResolvedValue({ data: { user: verifiedUser }, error: null }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(unsafeLogin.client);
    const unsafeRes = await loginWithPasswordAction({
      email: 'maria@example.com',
      password: 'Password1',
      nextPath: '//evil.com/phish',
    });
    expect(unsafeRes).toEqual({ ok: true, redirectTo: '/' });
  });
});

describe('LoginForm UI', () => {
  it('renders Email + Password, >= 44x44px Show/Hide toggle, Forgot password? & Create account links, with zero Google OAuth or OTP controls', () => {
    render(<LoginForm nextPath="/saints/francis" initialEmail="maria@example.com" />);

    const emailInput = screen.getByLabelText('Email address') as HTMLInputElement;
    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(emailInput.value).toBe('maria@example.com');
    expect(passwordInput.type).toBe('password');

    const toggleBtn = screen.getByRole('button', { name: 'Show password' });
    expect(toggleBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const forgotLink = screen.getByRole('link', { name: 'Forgot password?' });
    expect(forgotLink).toHaveAttribute(
      'href',
      '/forgot-password?email=maria%40example.com&next=%2Fsaints%2Ffrancis',
    );
    expect(forgotLink).toHaveClass('min-h-[44px]', 'min-w-[44px]');

    const createAccountLink = screen.getByRole('link', { name: 'Create account' });
    expect(createAccountLink).toHaveAttribute('href', '/register?next=%2Fsaints%2Ffrancis');
    expect(createAccountLink).toHaveClass('min-h-[44px]', 'min-w-[44px]');

    expect(screen.queryByRole('button', { name: /google/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /6-digit/i })).not.toBeInTheDocument();
  });

  it('shows warm Create an account first callout with 1-tap /register link preserving email and non-root next', async () => {
    mocks.lookupProfileByEmail.mockResolvedValue({ ok: true, profile: null });

    render(<LoginForm nextPath="/saints/joseph" />);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'Unregistered@Example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Create an account first/i);
    const registerCta = within(alert).getByRole('link', { name: 'Create an account' });
    expect(registerCta).toHaveAttribute(
      'href',
      '/register?email=unregistered%40example.com&next=%2Fsaints%2Fjoseph',
    );
    expect(registerCta).toHaveClass('min-h-[44px]', 'min-w-[44px]');

    cleanup();
    render(<LoginForm nextPath="/" />);
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'unregistered@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    const rootAlert = await screen.findByRole('alert');
    expect(within(rootAlert).getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register?email=unregistered%40example.com',
    );
  });

  it('routes unfinished accounts to Finish account setup and wrong passwords to Reset password', async () => {
    mocks.lookupProfileByEmail.mockResolvedValueOnce({
      ok: true,
      profile: {
        id: '22222222-2222-4222-8222-222222222222',
        email: 'unfinished@example.com',
        first_name: 'Paul',
        last_name: 'Cruz',
        role: 'user',
        password_configured: false,
      },
    });

    render(<LoginForm nextPath="/prayers" />);
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'unfinished@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    const incompleteAlert = await screen.findByRole('alert');
    const finishCta = within(incompleteAlert).getByRole('link', { name: 'Finish account setup' });
    expect(finishCta).toHaveAttribute(
      'href',
      '/register?email=unfinished%40example.com&next=%2Fprayers',
    );

    mocks.lookupProfileByEmail.mockResolvedValueOnce({
      ok: true,
      profile: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'maria@example.com',
        first_name: 'Maria',
        last_name: 'Santos',
        role: 'user',
        password_configured: true,
      },
    });
    const wrongPw = createMockServerSupabase({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: {},
        error: { code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(wrongPw.client);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'maria@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Wrong123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    const invalidPwAlert = await screen.findByRole('alert');
    expect(invalidPwAlert).toHaveTextContent(
      'Incorrect password. Please try again or reset your password.',
    );
    expect(within(invalidPwAlert).getByRole('link', { name: 'Reset password' })).toHaveAttribute(
      'href',
      '/forgot-password?email=maria%40example.com&next=%2Fprayers',
    );
  });

  it('redirects with router.replace and router.refresh on valid sign-in', async () => {
    mocks.lookupProfileByEmail.mockResolvedValue({
      ok: true,
      profile: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'maria@example.com',
        first_name: 'Maria',
        last_name: 'Santos',
        role: 'user',
        password_configured: true,
      },
    });
    const okLogin = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(okLogin.client);

    render(<LoginForm nextPath="/favourites" />);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'maria@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Saintly2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(mocks.routerReplace).toHaveBeenCalledWith('/favourites');
      expect(mocks.routerRefresh).toHaveBeenCalledTimes(1);
    });
  });
});

describe('forgot-password server actions', () => {
  it('validates input and enforces single-use Turnstile on ACCOUNT_NOT_FOUND vs existing accounts', async () => {
    const invalid = await requestPasswordResetCodeAction({ email: 'bad-email' });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.code).toBe('INVALID_INPUT');
    }
    expect(mocks.lookupProfileByEmail).not.toHaveBeenCalled();

    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    expect(
      await requestPasswordResetCodeAction({ email: 'maria@example.com', captchaToken: ' ' }),
    ).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Please complete the security check and try again.',
    });
    expect(mocks.lookupProfileByEmail).not.toHaveBeenCalled();

    const { client, spies } = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(client);
    mocks.lookupProfileByEmail.mockResolvedValueOnce({ ok: true, profile: null });
    mocks.verifyTurnstileToken.mockResolvedValueOnce({ ok: true });

    expect(
      await requestPasswordResetCodeAction({
        email: 'Missing@Example.com',
        captchaToken: 'tok-missing',
      }),
    ).toEqual({
      ok: false,
      code: 'ACCOUNT_NOT_FOUND',
      email: 'missing@example.com',
      error: "We couldn't find an account with this email. Create an account first to get started.",
    });
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledTimes(1);
    expect(spies.signInWithOtp).not.toHaveBeenCalled();

    mocks.verifyTurnstileToken.mockClear();
    mocks.lookupProfileByEmail.mockResolvedValueOnce({
      ok: true,
      profile: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'maria@example.com',
        first_name: 'Maria',
        last_name: 'Santos',
        role: 'user',
        password_configured: true,
      },
    });

    expect(
      await requestPasswordResetCodeAction({
        email: 'Maria@Example.com',
        captchaToken: 'tok-existing',
      }),
    ).toEqual({
      ok: true,
      email: 'maria@example.com',
    });
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
    expect(spies.signInWithOtp).toHaveBeenCalledWith({
      email: 'maria@example.com',
      options: {
        shouldCreateUser: false,
        captchaToken: 'tok-existing',
      },
    });
  });

  it('maps GoTrue captcha, 429 rate-limit, and generic send errors on reset code requests', async () => {
    mocks.lookupProfileByEmail.mockResolvedValue({
      ok: true,
      profile: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'maria@example.com',
        first_name: 'Maria',
        last_name: 'Santos',
        role: 'user',
        password_configured: true,
      },
    });

    const captchaFail = createMockServerSupabase({
      signInWithOtp: vi.fn().mockResolvedValue({
        data: {},
        error: { message: 'captcha failed', status: 400 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(captchaFail.client);
    expect(await requestPasswordResetCodeAction({ email: 'maria@example.com' })).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Security verification expired or failed. Please try again.',
    });

    const rateFail = createMockServerSupabase({
      signInWithOtp: vi.fn().mockResolvedValue({
        data: {},
        error: { message: 'rate limit exceeded', status: 429 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(rateFail.client);
    expect(await requestPasswordResetCodeAction({ email: 'maria@example.com' })).toEqual({
      ok: false,
      code: 'RATE_LIMITED',
      error: 'Please wait 30 seconds before requesting another 6-digit code.',
    });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const genericFail = createMockServerSupabase({
      signInWithOtp: vi.fn().mockResolvedValue({
        data: {},
        error: { message: 'SMTP unavailable', code: 'unexpected_failure', status: 500 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(genericFail.client);
    expect(await requestPasswordResetCodeAction({ email: 'maria@example.com' })).toEqual({
      ok: false,
      code: 'SEND_FAILED',
      error: 'Could not send your reset code. Please check your email and try again.',
    });
    expect(errorSpy).toHaveBeenCalled();
  });

  it('verifies 6-digit reset OTP with type: email and requires an authenticated getUser session', async () => {
    expect(
      await verifyPasswordResetCodeAction({ email: 'maria@example.com', token: '1234' }),
    ).toEqual({
      ok: false,
      error: 'Please enter the 6-digit code from your email.',
    });

    const badOtp = createMockServerSupabase({
      verifyOtp: vi.fn().mockResolvedValue({ data: {}, error: { message: 'Invalid token' } }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(badOtp.client);
    expect(
      await verifyPasswordResetCodeAction({ email: 'maria@example.com', token: '123456' }),
    ).toEqual({
      ok: false,
      error: 'That code did not match or has expired. Please try again.',
    });

    const noSession = createMockServerSupabase({
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(noSession.client);
    expect(
      await verifyPasswordResetCodeAction({ email: 'maria@example.com', token: '123456' }),
    ).toEqual({
      ok: false,
      error: 'Could not verify your session. Please try again.',
    });

    const okOtp = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValueOnce(okOtp.client);
    expect(
      await verifyPasswordResetCodeAction({ email: 'Maria@Example.com', token: '654321' }),
    ).toEqual({
      ok: true,
      email: 'maria@example.com',
    });
    expect(okOtp.spies.verifyOtp).toHaveBeenCalledWith({
      email: 'maria@example.com',
      token: '654321',
      type: 'email',
    });
  });

  it('completes password reset preserving session via updateUser, maps same_password, sets password_configured = true, promotes admin, and revalidates paths', async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ user: null });
    expect(
      await completePasswordResetAction({
        password: 'NewPassword1',
        confirmPassword: 'NewPassword1',
      }),
    ).toEqual({
      ok: false,
      error: 'Please verify your email address with the 6-digit reset code first.',
    });

    const verifiedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'maria@example.com',
      email_confirmed_at: '2026-04-12T10:00:00.000Z',
    };
    const weakServer = createMockServerSupabase();
    mocks.getCurrentUser.mockResolvedValueOnce({ supabase: weakServer.client, user: verifiedUser });
    const weakPw = await completePasswordResetAction({
      password: 'weak',
      confirmPassword: 'weak',
    });
    expect(weakPw.ok).toBe(false);

    const samePwServer = createMockServerSupabase({
      updateUser: vi.fn().mockResolvedValue({
        data: {},
        error: {
          code: 'same_password',
          message: 'New password should be different from the old password.',
        },
      }),
    });
    mocks.getCurrentUser.mockResolvedValueOnce({
      supabase: samePwServer.client,
      user: verifiedUser,
    });
    const samePwAdmin = createMockAdminSupabase();
    mocks.createAdminSupabaseClient.mockReturnValueOnce(samePwAdmin.client);
    expect(
      await completePasswordResetAction({
        password: 'NewPassword1',
        confirmPassword: 'NewPassword1',
      }),
    ).toEqual({
      ok: false,
      error: 'Please choose a new password that is different from your previous password.',
    });

    const okServer = createMockServerSupabase();
    mocks.getCurrentUser.mockResolvedValueOnce({ supabase: okServer.client, user: verifiedUser });
    const admin = createMockAdminSupabase();
    mocks.createAdminSupabaseClient.mockReturnValueOnce(admin.client);

    const res = await completePasswordResetAction({
      password: 'NewPassword1',
      confirmPassword: 'NewPassword1',
      nextPath: '/saints/therese',
    });

    expect(res).toEqual({ ok: true, redirectTo: '/saints/therese' });
    expect(okServer.spies.updateUser).toHaveBeenCalledWith({
      password: 'NewPassword1',
    });
    expect(admin.spies.update).toHaveBeenCalledWith({ password_configured: true });
    expect(admin.spies.updateEq).toHaveBeenCalledWith('id', verifiedUser.id);
    expect(mocks.promoteVerifiedInitialAdmin).toHaveBeenCalledWith(verifiedUser, admin.client);
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/account');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/saints/therese');
  });
});

describe('ForgotPasswordForm UI', () => {
  it('shows ACCOUNT_NOT_FOUND alert with 1-tap /register link when email does not exist', async () => {
    mocks.lookupProfileByEmail.mockResolvedValue({ ok: true, profile: null });

    render(<ForgotPasswordForm nextPath="/saints/francis" />);

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'NoAccount@Example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send 6-digit reset code' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Create an account first/i);
    const registerLink = within(alert).getByRole('link', { name: 'Create an account' });
    expect(registerLink).toHaveAttribute(
      'href',
      '/register?email=noaccount%40example.com&next=%2Fsaints%2Ffrancis',
    );
    expect(registerLink).toHaveClass('min-h-[44px]', 'min-w-[44px]');
  });

  it('completes the full 3-step password reset flow reusing PasswordChecklist and supports Change email + 30s Resend cooldown', async () => {
    vi.useFakeTimers();
    mocks.lookupProfileByEmail.mockResolvedValue({
      ok: true,
      profile: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'maria@example.com',
        first_name: 'Maria',
        last_name: 'Santos',
        role: 'user',
        password_configured: true,
      },
    });
    const serverSupabase = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(serverSupabase.client);

    const verifiedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'maria@example.com',
      email_confirmed_at: '2026-04-12T10:00:00.000Z',
    };
    mocks.getCurrentUser.mockResolvedValue({ supabase: serverSupabase.client, user: verifiedUser });
    const admin = createMockAdminSupabase();
    mocks.createAdminSupabaseClient.mockReturnValue(admin.client);

    render(<ForgotPasswordForm nextPath="/prayers" initialEmail="maria@example.com" />);

    const stepsList = screen.getByRole('list', { name: 'Password reset steps' });
    expect(within(stepsList).getByText('1. Email')).toHaveAttribute('aria-current', 'step');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send 6-digit reset code' }));
    });

    expect(within(stepsList).getByText('2. Verify Code')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('button', { name: 'Resend code (30s)' })).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    const resendBtn = screen.getByRole('button', { name: 'Resend code' });
    expect(resendBtn).toBeEnabled();
    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(serverSupabase.spies.signInWithOtp).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Change email' }));
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe(
      'maria@example.com',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send 6-digit reset code' }));
    });

    const otpInput = screen.getByLabelText('6-digit reset code') as HTMLInputElement;
    fireEvent.change(otpInput, { target: { value: '98xx765432' } });
    expect(otpInput.value).toBe('987654');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Verify code' }));
    });

    expect(within(stepsList).getByText('3. New Password')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/Email verified:/i)).toHaveTextContent(
      'Email verified: maria@example.com',
    );

    const submitBtn = screen.getByRole('button', { name: 'Save new password & sign in' });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'Saintly2026' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'Saintly2026' },
    });
    expect(submitBtn).toBeEnabled();

    await act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(mocks.routerReplace).toHaveBeenCalledWith('/prayers');
    expect(mocks.routerRefresh).toHaveBeenCalledTimes(1);
  });
});

describe('/auth/callback GET route', () => {
  it('routes verified users with password_configured = false to /register (preserving non-root next)', async () => {
    const unfinished = createMockServerSupabase({ profile: { password_configured: false } });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(unfinished.client);

    const rootRes = await authCallbackGet(
      new Request('https://saintly.app/auth/callback?token_hash=abc&type=email'),
    );
    expect(rootRes.status).toBe(307);
    expect(rootRes.headers.get('location')).toBe('https://saintly.app/register');
    expect(mocks.promoteVerifiedInitialAdmin).toHaveBeenCalledTimes(1);

    const unfinishedDeep = createMockServerSupabase({ profile: { password_configured: false } });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(unfinishedDeep.client);

    const deepRes = await authCallbackGet(
      new Request(
        'https://saintly.app/auth/callback?token_hash=abc&type=email&next=%2Fsaints%2Ffrancis',
      ),
    );
    expect(deepRes.status).toBe(307);
    expect(deepRes.headers.get('location')).toBe(
      'https://saintly.app/register?next=%2Fsaints%2Ffrancis',
    );
  });

  it('routes verified users with password_configured = true to safeNextPath', async () => {
    const configured = createMockServerSupabase({ profile: { password_configured: true } });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(configured.client);

    const res = await authCallbackGet(
      new Request(
        'https://saintly.app/auth/callback?code=pkce-code&next=%2Fsaints%2Ffrancis',
      ),
    );
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://saintly.app/saints/francis');
  });

  it('redirects invalid or failed callback attempts to /login?error=auth_callback_failed', async () => {
    const failed = createMockServerSupabase({
      verifyOtp: vi.fn().mockResolvedValue({ data: {}, error: { message: 'Expired' } }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(failed.client);

    const res = await authCallbackGet(
      new Request(
        'https://saintly.app/auth/callback?token_hash=bad&type=email&next=%2Ffavourites',
      ),
    );
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      'https://saintly.app/login?error=auth_callback_failed&next=%2Ffavourites',
    );

    const missingParamsRes = await authCallbackGet(
      new Request('https://saintly.app/auth/callback'),
    );
    expect(missingParamsRes.status).toBe(307);
    expect(missingParamsRes.headers.get('location')).toBe(
      'https://saintly.app/login?error=auth_callback_failed&next=%2F',
    );
  });
});
