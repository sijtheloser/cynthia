import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  changePasswordAction,
  updateProfileNamesAction,
} from '@/app/(reader)/account/actions';

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  requireUser: vi.fn(),
  createAdminSupabaseClient: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock('@/lib/auth/guards', () => ({
  requireUser: mocks.requireUser,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabaseClient: mocks.createAdminSupabaseClient,
}));

function createMockUserSupabase(options?: {
  profileUpdateError?: { code?: string } | null;
  authUpdateUserError?: { code?: string; status?: number } | null;
  signInWithPasswordError?: { code?: string; message?: string; status?: number } | null;
}) {
  const updateEq = vi.fn().mockResolvedValue({ error: options?.profileUpdateError ?? null });
  const update = vi.fn(() => ({ eq: updateEq }));
  const from = vi.fn(() => ({ update }));
  const updateUser = vi.fn().mockResolvedValue({
    data: { user: {} },
    error: options?.authUpdateUserError ?? null,
  });
  const signInWithPassword = vi.fn().mockResolvedValue({
    data: {},
    error: options?.signInWithPasswordError ?? null,
  });

  return {
    client: {
      from,
      auth: {
        updateUser,
        signInWithPassword,
      },
    },
    spies: {
      from,
      update,
      updateEq,
      updateUser,
      signInWithPassword,
    },
  };
}

function createMockAdminSupabase(options?: {
  updateUserError?: { code?: string; status?: number } | null;
  profileUpdateError?: { code?: string } | null;
}) {
  const updateEq = vi.fn().mockResolvedValue({ error: options?.profileUpdateError ?? null });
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

const TEST_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'maria@example.com',
  email_confirmed_at: '2026-04-12T10:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('TURNSTILE_SECRET_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('updateProfileNamesAction', () => {
  it('validates First & Last Name with Zod before mutating', async () => {
    const mockSupabase = createMockUserSupabase();
    mocks.requireUser.mockResolvedValue({ supabase: mockSupabase.client, user: TEST_USER });

    const res = await updateProfileNamesAction({ firstName: '   ', lastName: 'Santos' });
    expect(res.ok).toBe(false);
    expect(mockSupabase.spies.update).not.toHaveBeenCalled();
  });

  it('updates profiles, syncs auth metadata non-fatally, and revalidates all primary reader routes', async () => {
    const mockSupabase = createMockUserSupabase();
    mocks.requireUser.mockResolvedValue({ supabase: mockSupabase.client, user: TEST_USER });

    const res = await updateProfileNamesAction({ firstName: '  Clara ', lastName: ' Vega ' });
    expect(res).toEqual({
      ok: true,
      firstName: 'Clara',
      lastName: 'Vega',
      displayName: 'Clara Vega',
    });

    expect(mockSupabase.spies.update).toHaveBeenCalledWith({
      first_name: 'Clara',
      last_name: 'Vega',
      display_name: 'Clara Vega',
    });
    expect(mockSupabase.spies.updateEq).toHaveBeenCalledWith('id', TEST_USER.id);
    expect(mockSupabase.spies.updateUser).toHaveBeenCalledWith({
      data: {
        first_name: 'Clara',
        last_name: 'Vega',
        full_name: 'Clara Vega',
      },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/account');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/saints');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/prayers');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/favourites');
  });
});

describe('changePasswordAction', () => {
  it('validates input and requires Turnstile token when TURNSTILE_SECRET_KEY is configured', async () => {
    const mockSupabase = createMockUserSupabase();
    mocks.requireUser.mockResolvedValue({ supabase: mockSupabase.client, user: TEST_USER });

    const weak = await changePasswordAction({
      currentPassword: 'OldPassword1',
      password: 'weak',
      confirmPassword: 'weak',
    });
    expect(weak.ok).toBe(false);
    expect(mockSupabase.spies.signInWithPassword).not.toHaveBeenCalled();

    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');
    const missingToken = await changePasswordAction({
      currentPassword: 'OldPassword1',
      password: 'NewPassword2',
      confirmPassword: 'NewPassword2',
      captchaToken: '   ',
    });
    expect(missingToken).toEqual({
      ok: false,
      error: 'Please complete the security check and try again.',
    });
    expect(mockSupabase.spies.signInWithPassword).not.toHaveBeenCalled();
  });

  it('maps incorrect current password, captcha, and rate-limit errors cleanly without updating password', async () => {
    const wrongPw = createMockUserSupabase({
      signInWithPasswordError: {
        code: 'invalid_credentials',
        message: 'Invalid login credentials',
        status: 400,
      },
    });
    mocks.requireUser.mockResolvedValueOnce({ supabase: wrongPw.client, user: TEST_USER });
    expect(
      await changePasswordAction({
        currentPassword: 'WrongPassword1',
        password: 'NewPassword2',
        confirmPassword: 'NewPassword2',
      }),
    ).toEqual({
      ok: false,
      error: 'Current password is incorrect.',
    });
    expect(mocks.createAdminSupabaseClient).not.toHaveBeenCalled();

    const captchaFail = createMockUserSupabase({
      signInWithPasswordError: { message: 'captcha verification failed', status: 400 },
    });
    mocks.requireUser.mockResolvedValueOnce({ supabase: captchaFail.client, user: TEST_USER });
    expect(
      await changePasswordAction({
        currentPassword: 'OldPassword1',
        password: 'NewPassword2',
        confirmPassword: 'NewPassword2',
      }),
    ).toEqual({
      ok: false,
      error: 'Security verification expired or failed. Please try again.',
    });

    const rateFail = createMockUserSupabase({
      signInWithPasswordError: { message: 'Too many requests', status: 429 },
    });
    mocks.requireUser.mockResolvedValueOnce({ supabase: rateFail.client, user: TEST_USER });
    expect(
      await changePasswordAction({
        currentPassword: 'OldPassword1',
        password: 'NewPassword2',
        confirmPassword: 'NewPassword2',
      }),
    ).toEqual({
      ok: false,
      error: 'Too many attempts. Please wait a moment and try again.',
    });
  });

  it('verifies current password with captchaToken, maps same_password, updates password via updateUser, sets password_configured, and revalidates /account', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'live-secret');

    const samePwSupabase = createMockUserSupabase({
      authUpdateUserError: { code: 'same_password', status: 422 },
    });
    mocks.requireUser.mockResolvedValueOnce({ supabase: samePwSupabase.client, user: TEST_USER });
    expect(
      await changePasswordAction({
        currentPassword: 'OldPassword1',
        password: 'OldPassword1',
        confirmPassword: 'OldPassword1',
        captchaToken: 'tok-same',
      }),
    ).toEqual({
      ok: false,
      error: 'Your new password must be different from your current password.',
    });
    expect(mocks.createAdminSupabaseClient).not.toHaveBeenCalled();

    const mockSupabase = createMockUserSupabase();
    mocks.requireUser.mockResolvedValue({ supabase: mockSupabase.client, user: TEST_USER });

    const admin = createMockAdminSupabase();
    mocks.createAdminSupabaseClient.mockReturnValue(admin.client);

    const res = await changePasswordAction({
      currentPassword: 'OldPassword1',
      password: 'NewPassword2',
      confirmPassword: 'NewPassword2',
      captchaToken: 'tok-change',
    });

    expect(res).toEqual({ ok: true });
    expect(mockSupabase.spies.signInWithPassword).toHaveBeenCalledWith({
      email: 'maria@example.com',
      password: 'OldPassword1',
      options: { captchaToken: 'tok-change' },
    });
    expect(mockSupabase.spies.updateUser).toHaveBeenCalledWith({
      password: 'NewPassword2',
    });
    expect(admin.spies.update).toHaveBeenCalledWith({ password_configured: true });
    expect(admin.spies.updateEq).toHaveBeenCalledWith('id', TEST_USER.id);
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/account');
  });
});
