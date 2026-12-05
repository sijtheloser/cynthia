import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  completeRegistrationAction,
  requestRegistrationCodeAction,
  verifyRegistrationCodeAction,
} from '@/app/(auth)/register/actions';
import { PasswordChecklist } from '@/components/auth/PasswordChecklist';
import { RegisterForm } from '@/components/auth/RegisterForm';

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

vi.mock('@/lib/auth/guards', () => ({
  getCurrentUser: mocks.getCurrentUser,
  promoteVerifiedInitialAdmin: mocks.promoteVerifiedInitialAdmin,
}));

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
  signInWithOtp?: ReturnType<typeof vi.fn>;
  verifyOtp?: ReturnType<typeof vi.fn>;
  getUser?: ReturnType<typeof vi.fn>;
  updateUser?: ReturnType<typeof vi.fn>;
}) {
  const signInWithOtp = overrides?.signInWithOtp ?? vi.fn().mockResolvedValue({ data: {}, error: null });
  const verifyOtp = overrides?.verifyOtp ?? vi.fn().mockResolvedValue({ data: {}, error: null });
  const updateUser = overrides?.updateUser ?? vi.fn().mockResolvedValue({ data: { user: {} }, error: null });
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

  return {
    client: {
      auth: {
        signInWithOtp,
        verifyOtp,
        getUser,
        updateUser,
      },
    },
    spies: {
      signInWithOtp,
      verifyOtp,
      getUser,
      updateUser,
    },
  };
}

function createMockAdminSupabase(options?: {
  existingProfile?: { password_configured: boolean } | null;
  profileLookupError?: { code?: string } | null;
  updateUserError?: { code?: string; status?: number } | null;
  profileUpdateError?: { code?: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: options?.existingProfile ?? { password_configured: false },
    error: options?.profileLookupError ?? null,
  });
  const selectEq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq: selectEq }));

  const updateEq = vi.fn().mockResolvedValue({
    error: options?.profileUpdateError ?? null,
  });
  const update = vi.fn(() => ({ eq: updateEq }));

  const from = vi.fn(() => ({ select, update }));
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
      select,
      selectEq,
      maybeSingle,
      update,
      updateEq,
      updateUserById,
    },
  };
}

function ControlledPasswordChecklist() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  return (
    <PasswordChecklist
      password={password}
      confirmPassword={confirmPassword}
      onPasswordChange={setPassword}
      onConfirmPasswordChange={setConfirmPassword}
    />
  );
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

describe('PasswordChecklist component', () => {
  it('updates all 4 password rules and Passwords match live and shows mismatch helper text', () => {
    render(<ControlledPasswordChecklist />);

    const passwordInput = screen.getByLabelText('Password');
    const confirmInput = screen.getByLabelText('Confirm password');
    const list = screen.getByRole('list', { name: 'Password requirements' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(5);

    const expectMetState = (expected: [boolean, boolean, boolean, boolean, boolean]) => {
      expected.forEach((met, index) => {
        expect(items[index]).toHaveAttribute('data-met', met ? 'true' : 'false');
      });
    };

    expectMetState([false, false, false, false, false]);
    expect(screen.queryByText('Passwords do not match yet.')).not.toBeInTheDocument();

    fireEvent.change(passwordInput, { target: { value: 'saint' } });
    expectMetState([false, false, true, false, false]);

    fireEvent.change(passwordInput, { target: { value: 'Saintly' } });
    expectMetState([false, true, true, false, false]);

    fireEvent.change(passwordInput, { target: { value: 'Saintly1' } });
    expectMetState([true, true, true, true, false]);

    fireEvent.change(confirmInput, { target: { value: 'Saintly2' } });
    expectMetState([true, true, true, true, false]);
    expect(screen.getByText('Passwords do not match yet.')).toBeInTheDocument();

    fireEvent.change(confirmInput, { target: { value: 'Saintly1' } });
    expectMetState([true, true, true, true, true]);
    expect(screen.queryByText('Passwords do not match yet.')).not.toBeInTheDocument();
  });

  it('toggles Show/Hide visibility with >= 44x44px touch targets and aria-pressed state', () => {
    render(<ControlledPasswordChecklist />);

    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    const confirmInput = screen.getByLabelText('Confirm password') as HTMLInputElement;

    const showPasswordBtn = screen.getByRole('button', { name: 'Show password' });
    const showConfirmBtn = screen.getByRole('button', { name: 'Show confirm password' });

    expect(showPasswordBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    expect(showConfirmBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    expect(showPasswordBtn).toHaveAttribute('aria-pressed', 'false');
    expect(showConfirmBtn).toHaveAttribute('aria-pressed', 'false');
    expect(passwordInput.type).toBe('password');
    expect(confirmInput.type).toBe('password');

    fireEvent.click(showPasswordBtn);
    expect(passwordInput.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(showConfirmBtn);
    expect(confirmInput.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide confirm password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('registration server actions', () => {
  it('validates input with Zod and enforces required Turnstile token before querying the DB', async () => {
    const invalid = await requestRegistrationCodeAction({
      firstName: '',
      lastName: 'Santos',
      email: 'not-an-email',
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.code).toBe('INVALID_INPUT');
    }
    expect(mocks.lookupProfileByEmail).not.toHaveBeenCalled();

    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    const missingToken = await requestRegistrationCodeAction({
      firstName: 'Maria',
      lastName: 'Santos',
      email: 'maria@example.com',
      captchaToken: '   ',
    });
    expect(missingToken).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Please complete the security check and try again.',
    });
    expect(mocks.lookupProfileByEmail).not.toHaveBeenCalled();
  });

  it('verifies Turnstile once on ACCOUNT_EXISTS without calling signInWithOtp', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    const { client, spies } = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(client);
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
    mocks.verifyTurnstileToken.mockResolvedValueOnce({ ok: true });

    const existing = await requestRegistrationCodeAction({
      firstName: 'Maria',
      lastName: 'Santos',
      email: 'Maria@Example.com',
      captchaToken: 'single-use-token',
    });

    expect(existing).toEqual({
      ok: false,
      code: 'ACCOUNT_EXISTS',
      email: 'maria@example.com',
      error: 'An account with this email already exists. Please sign in instead.',
    });
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledTimes(1);
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledWith('single-use-token');
    expect(spies.signInWithOtp).not.toHaveBeenCalled();

    mocks.verifyTurnstileToken.mockResolvedValueOnce({
      ok: false,
      error: 'Security verification expired or failed. Please try again.',
    });
    const failedCaptcha = await requestRegistrationCodeAction({
      firstName: 'Maria',
      lastName: 'Santos',
      email: 'maria@example.com',
      captchaToken: 'bad-token',
    });
    expect(failedCaptcha).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Security verification expired or failed. Please try again.',
    });
  });

  it('passes single-use captchaToken directly to signInWithOtp for new and unfinished accounts without double-verifying', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    const { client, spies } = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(client);

    mocks.lookupProfileByEmail.mockResolvedValueOnce({ ok: true, profile: null });
    const newAccountRes = await requestRegistrationCodeAction({
      firstName: '  Maria ',
      lastName: ' Santos ',
      email: '  Maria@Example.COM ',
      captchaToken: 'token-1',
    });

    expect(newAccountRes).toEqual({
      ok: true,
      email: 'maria@example.com',
      firstName: 'Maria',
      lastName: 'Santos',
    });
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
    expect(spies.signInWithOtp).toHaveBeenCalledWith({
      email: 'maria@example.com',
      options: {
        shouldCreateUser: true,
        data: { first_name: 'Maria', last_name: 'Santos' },
        captchaToken: 'token-1',
      },
    });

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
    const unfinishedRes = await requestRegistrationCodeAction({
      firstName: 'Paul',
      lastName: 'Cruz',
      email: 'unfinished@example.com',
      captchaToken: 'token-2',
    });
    expect(unfinishedRes.ok).toBe(true);
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
    expect(spies.signInWithOtp).toHaveBeenCalledTimes(2);
  });

  it('maps GoTrue captcha, 429 rate-limit, and generic send errors cleanly', async () => {
    mocks.lookupProfileByEmail.mockResolvedValue({ ok: true, profile: null });

    const captchaFail = createMockServerSupabase({
      signInWithOtp: vi.fn().mockResolvedValue({
        data: {},
        error: { message: 'captcha verification process failed', status: 400 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(captchaFail.client);
    expect(
      await requestRegistrationCodeAction({
        firstName: 'Maria',
        lastName: 'Santos',
        email: 'maria@example.com',
      }),
    ).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Security verification expired or failed. Please try again.',
    });

    const rateLimited = createMockServerSupabase({
      signInWithOtp: vi.fn().mockResolvedValue({
        data: {},
        error: { message: 'For security purposes, you can only request this after 30 seconds.', status: 429 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(rateLimited.client);
    expect(
      await requestRegistrationCodeAction({
        firstName: 'Maria',
        lastName: 'Santos',
        email: 'maria@example.com',
      }),
    ).toEqual({
      ok: false,
      code: 'RATE_LIMITED',
      error: 'Please wait 30 seconds before requesting another 6-digit code.',
    });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const genericFail = createMockServerSupabase({
      signInWithOtp: vi.fn().mockResolvedValue({
        data: {},
        error: { message: 'SMTP down', code: 'unexpected_failure', status: 500 },
      }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(genericFail.client);
    expect(
      await requestRegistrationCodeAction({
        firstName: 'Maria',
        lastName: 'Santos',
        email: 'maria@example.com',
      }),
    ).toEqual({
      ok: false,
      code: 'SEND_FAILED',
      error: 'Could not send your verification code. Please check your email and try again.',
    });
    expect(errorSpy).toHaveBeenCalled();
  });

  it('verifies 6-digit email OTP codes and requires an authenticated getUser session', async () => {
    expect(
      await verifyRegistrationCodeAction({ email: 'maria@example.com', token: '123' }),
    ).toEqual({
      ok: false,
      error: 'Please enter the 6-digit code from your email.',
    });

    const badOtp = createMockServerSupabase({
      verifyOtp: vi.fn().mockResolvedValue({ data: {}, error: { message: 'Token expired' } }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(badOtp.client);
    expect(
      await verifyRegistrationCodeAction({ email: 'maria@example.com', token: '123456' }),
    ).toEqual({
      ok: false,
      error: 'That code did not match or has expired. Please try again.',
    });

    const noUser = createMockServerSupabase({
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
    });
    mocks.createServerSupabaseClient.mockResolvedValueOnce(noUser.client);
    expect(
      await verifyRegistrationCodeAction({ email: 'maria@example.com', token: '123456' }),
    ).toEqual({
      ok: false,
      error: 'Could not verify your session. Please try again.',
    });

    const okOtp = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValueOnce(okOtp.client);
    expect(
      await verifyRegistrationCodeAction({ email: 'Maria@Example.com', token: '654321' }),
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

  it('guards completeRegistrationAction against unauthenticated, unconfirmed, or already-configured accounts', async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ user: null });
    expect(
      await completeRegistrationAction({
        firstName: 'Maria',
        lastName: 'Santos',
        password: 'Password1',
        confirmPassword: 'Password1',
      }),
    ).toEqual({
      ok: false,
      error: 'Please verify your email address with the 6-digit code first.',
    });

    mocks.getCurrentUser.mockResolvedValueOnce({
      user: { id: 'u-1', email: 'maria@example.com', email_confirmed_at: null },
    });
    expect(
      await completeRegistrationAction({
        firstName: 'Maria',
        lastName: 'Santos',
        password: 'Password1',
        confirmPassword: 'Password1',
      }),
    ).toEqual({
      ok: false,
      error: 'Please verify your email address with the 6-digit code first.',
    });

    const alreadyConfiguredServer = createMockServerSupabase();
    const alreadyConfiguredAdmin = createMockAdminSupabase({
      existingProfile: { password_configured: true },
    });
    mocks.createAdminSupabaseClient.mockReturnValueOnce(alreadyConfiguredAdmin.client);
    mocks.getCurrentUser.mockResolvedValueOnce({
      supabase: alreadyConfiguredServer.client,
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'maria@example.com',
        email_confirmed_at: '2026-04-12T10:00:00.000Z',
      },
    });
    expect(
      await completeRegistrationAction({
        firstName: 'Maria',
        lastName: 'Santos',
        password: 'Password1',
        confirmPassword: 'Password1',
      }),
    ).toEqual({
      ok: false,
      error: 'Your account is already set up. Manage your password in Account settings.',
    });
    expect(alreadyConfiguredServer.spies.updateUser).not.toHaveBeenCalled();
  });

  it('completes registration: updates auth password, profile fields, promotes initial admin, and revalidates paths', async () => {
    const verifiedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'maria@example.com',
      email_confirmed_at: '2026-04-12T10:00:00.000Z',
    };
    const serverSupabase = createMockServerSupabase();
    mocks.getCurrentUser.mockResolvedValueOnce({
      supabase: serverSupabase.client,
      user: verifiedUser,
    });

    const admin = createMockAdminSupabase({
      existingProfile: { password_configured: false },
    });
    mocks.createAdminSupabaseClient.mockReturnValueOnce(admin.client);

    const result = await completeRegistrationAction({
      firstName: '  Maria ',
      lastName: ' Santos ',
      password: 'Password1',
      confirmPassword: 'Password1',
      nextPath: '/saints/joseph',
    });

    expect(result).toEqual({ ok: true, redirectTo: '/saints/joseph' });
    expect(serverSupabase.spies.updateUser).toHaveBeenCalledWith({
      password: 'Password1',
      data: {
        first_name: 'Maria',
        last_name: 'Santos',
        full_name: 'Maria Santos',
      },
    });
    expect(admin.spies.update).toHaveBeenCalledWith({
      first_name: 'Maria',
      last_name: 'Santos',
      display_name: 'Maria Santos',
      password_configured: true,
    });
    expect(admin.spies.updateEq).toHaveBeenCalledWith('id', verifiedUser.id);
    expect(mocks.promoteVerifiedInitialAdmin).toHaveBeenCalledWith(verifiedUser, admin.client);
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/account');
  });
});

describe('RegisterForm UI flow', () => {
  it('shows ACCOUNT_EXISTS alert with 1-tap /login link preserving email and nextPath (and omits next=/)', async () => {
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

    render(<RegisterForm nextPath="/saints/joseph" />);

    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Maria' } });
    fireEvent.change(screen.getByLabelText('Last Name'), { target: { value: 'Santos' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'maria@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('An account with this email already exists. Please sign in instead.');

    const signInLink = within(alert).getByRole('link', { name: 'Sign in with this email' });
    expect(signInLink).toHaveAttribute(
      'href',
      '/login?email=maria%40example.com&next=%2Fsaints%2Fjoseph',
    );
    expect(signInLink).toHaveClass('min-h-[44px]');

    cleanup();
    render(<RegisterForm nextPath="/" />);
    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Maria' } });
    fireEvent.change(screen.getByLabelText('Last Name'), { target: { value: 'Santos' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'maria@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

    const rootAlert = await screen.findByRole('alert');
    expect(within(rootAlert).getByRole('link', { name: 'Sign in with this email' })).toHaveAttribute(
      'href',
      '/login?email=maria%40example.com',
    );
  });

  it('completes the full 3-step registration flow and redirects with router.replace + router.refresh', async () => {
    const serverSupabase = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(serverSupabase.client);
    mocks.lookupProfileByEmail.mockResolvedValue({ ok: true, profile: null });

    const verifiedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'maria@example.com',
      email_confirmed_at: '2026-04-12T10:00:00.000Z',
    };
    mocks.getCurrentUser.mockResolvedValue({ supabase: serverSupabase.client, user: verifiedUser });
    const admin = createMockAdminSupabase({ existingProfile: { password_configured: false } });
    mocks.createAdminSupabaseClient.mockReturnValue(admin.client);

    render(<RegisterForm nextPath="/favourites" />);

    const stepsList = screen.getByRole('list', { name: 'Registration steps' });
    expect(within(stepsList).getByText('1. Details')).toHaveAttribute('aria-current', 'step');

    // Step 1: Details
    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Maria' } });
    fireEvent.change(screen.getByLabelText('Last Name'), { target: { value: 'Santos' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'maria@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

    // Step 2: Verify Email
    expect(
      await screen.findByText(/We sent a 6-digit verification code to/i),
    ).toHaveTextContent('We sent a 6-digit verification code to maria@example.com.');
    expect(within(stepsList).getByText('2. Verify Email')).toHaveAttribute('aria-current', 'step');

    const otpInput = screen.getByLabelText('6-digit verification code');
    fireEvent.change(otpInput, { target: { value: '12ab345678' } });
    expect((otpInput as HTMLInputElement).value).toBe('123456');

    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));

    // Step 3: Password
    expect(await screen.findByText(/Email verified:/i)).toHaveTextContent(
      'Email verified: maria@example.com',
    );
    expect(within(stepsList).getByText('3. Password')).toHaveAttribute('aria-current', 'step');

    const submitButton = screen.getByRole('button', { name: 'Create account & continue' });
    expect(submitButton).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Saintly2026' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Saintly2026' } });
    expect(submitButton).toBeEnabled();

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mocks.routerReplace).toHaveBeenCalledWith('/favourites');
      expect(mocks.routerRefresh).toHaveBeenCalledTimes(1);
    });
  });

  it('supports Step 2 Edit details preserving inputs and enforces the 30-second Resend cooldown', async () => {
    vi.useFakeTimers();
    const serverSupabase = createMockServerSupabase();
    mocks.createServerSupabaseClient.mockResolvedValue(serverSupabase.client);
    mocks.lookupProfileByEmail.mockResolvedValue({ ok: true, profile: null });

    render(<RegisterForm />);

    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Maria' } });
    fireEvent.change(screen.getByLabelText('Last Name'), { target: { value: 'Santos' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'maria@example.com' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    });

    const resendBtn = screen.getByRole('button', { name: 'Resend code (30s)' });
    expect(resendBtn).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    const enabledResendBtn = screen.getByRole('button', { name: 'Resend code' });
    expect(enabledResendBtn).toBeEnabled();

    await act(async () => {
      fireEvent.click(enabledResendBtn);
    });

    expect(serverSupabase.spies.signInWithOtp).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Resend code (30s)' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Edit details' }));

    expect((screen.getByLabelText('First Name') as HTMLInputElement).value).toBe('Maria');
    expect((screen.getByLabelText('Last Name') as HTMLInputElement).value).toBe('Santos');
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe('maria@example.com');
  });

  it('renders First Name and Last Name inputs when resumed directly on Step 3 with blank names', () => {
    render(
      <RegisterForm
        initialStep="password"
        initialEmail="maria@example.com"
        initialFirstName=""
        initialLastName=""
      />,
    );

    const firstNameInput = screen.getByLabelText('First Name');
    const lastNameInput = screen.getByLabelText('Last Name');
    const submitButton = screen.getByRole('button', { name: 'Create account & continue' });

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Saintly2026' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Saintly2026' } });
    expect(submitButton).toBeDisabled();

    fireEvent.change(firstNameInput, { target: { value: 'Maria' } });
    expect(submitButton).toBeDisabled();

    fireEvent.change(lastNameInput, { target: { value: 'Santos' } });
    expect(submitButton).toBeEnabled();
  });
});
