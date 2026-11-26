import '@testing-library/jest-dom/vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginForm, formatOtpSendError } from '@/components/auth/LoginForm';
import { isEmbeddedWebView, parseInitialAdminEmails, promoteVerifiedInitialAdmin } from '@/lib/auth/guards';
import type { Database } from '@/lib/supabase/database.types';

const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockSignInWithOtp = vi.fn();
const mockVerifyOtp = vi.fn();
const mockSignInWithOAuth = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: mockReplace,
    refresh: mockRefresh,
  }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      signInWithOtp: mockSignInWithOtp,
      verifyOtp: mockVerifyOtp,
      signInWithOAuth: mockSignInWithOAuth,
    },
  }),
}));

describe('auth guards & admin bootstrap', () => {
  const originalEnv = process.env.INITIAL_ADMIN_EMAILS;

  afterEach(() => {
    process.env.INITIAL_ADMIN_EMAILS = originalEnv;
  });

  it('parses INITIAL_ADMIN_EMAILS with trimming and case normalization', () => {
    const parsed = parseInitialAdminEmails(' Aunt@Example.com , ,DEV@example.org ');
    expect(parsed.has('aunt@example.com')).toBe(true);
    expect(parsed.has('dev@example.org')).toBe(true);
    expect(parsed.size).toBe(2);
  });

  it('detects embedded WhatsApp/Messenger/Instagram WebViews accurately', () => {
    expect(isEmbeddedWebView('Mozilla/5.0 (iPhone) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/420.0]')).toBe(true);
    expect(isEmbeddedWebView('Mozilla/5.0 Instagram 302.0.0.23')).toBe(true);
    expect(isEmbeddedWebView('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1')).toBe(false);
  });

  it('promotes only confirmed allowlisted users idempotently', async () => {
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

describe('LoginForm 6-digit OTP & WebView UX', () => {
  const originalTurnstile = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const originalUa = navigator.userAgent;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    mockReplace.mockReset();
    mockRefresh.mockReset();
    mockSignInWithOtp.mockReset();
    mockVerifyOtp.mockReset();
    mockSignInWithOAuth.mockReset();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })));
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = originalTurnstile;
    Object.defineProperty(navigator, 'userAgent', { value: originalUa, configurable: true });
    vi.unstubAllGlobals();
  });

  it('transitions from email submission to in-screen 6-digit OTP verification and redirects safely', async () => {
    mockSignInWithOtp.mockResolvedValue({ error: null });
    mockVerifyOtp.mockResolvedValue({ error: null });

    render(<LoginForm nextPath="/saints/francis" />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'Relative@Example.com' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /send 6-digit sign-in code/i }).closest('form')!);

    await waitFor(() => {
      expect(mockSignInWithOtp).toHaveBeenCalledWith({
        email: 'relative@example.com',
        options: { shouldCreateUser: true },
      });
    });

    const otpInput = await screen.findByLabelText(/6-digit sign-in code/i);
    fireEvent.change(otpInput, { target: { value: '12ab3456' } });
    expect((otpInput as HTMLInputElement).value).toBe('123456');

    fireEvent.submit(screen.getByRole('button', { name: /verify & sign in/i }).closest('form')!);

    await waitFor(() => {
      expect(mockVerifyOtp).toHaveBeenCalledWith({
        email: 'relative@example.com',
        token: '123456',
        type: 'email',
      });
      expect(mockReplace).toHaveBeenCalledWith('/saints/francis');
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('hides Google OAuth and displays guidance inside embedded chat WebViews', () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (iPhone) [FBAN/MessengerForiOS;FBAV/420.0]',
      configurable: true,
    });

    render(<LoginForm />);

    expect(screen.queryByRole('button', { name: /continue with google/i })).not.toBeInTheDocument();
    expect(screen.getByText(/inside a chat browser\?/i)).toBeInTheDocument();
  });

  it('formats offline, rate-limit cooldown, and generic OTP send errors accurately', () => {
    expect(
      formatOtpSendError({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }),
    ).toMatch(/unable to reach the sign-in service/i);
    expect(formatOtpSendError({ status: 429, message: 'Too many requests' })).toMatch(
      /wait 30 seconds/i,
    );
    expect(formatOtpSendError({ message: 'Unable to validate email address: invalid format' })).toBe(
      'Could not send your sign-in code. Please check your email and try again.',
    );
  });
});
