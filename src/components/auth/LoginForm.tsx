'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { isEmbeddedWebView } from '@/lib/auth/webview';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
      theme?: 'auto' | 'light' | 'dark';
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface LoginFormProps {
  nextPath?: string;
  compact?: boolean;
  initialError?: string | null;
}

type Step = 'email' | 'otp';

export interface OtpSendErrorLike {
  name?: string;
  message?: string;
  status?: number;
}

export function formatOtpSendError(error: OtpSendErrorLike): string {
  const message = error.message ?? '';
  if (
    error.name === 'AuthRetryableFetchError' ||
    /failed to fetch|networkerror|fetch failed/i.test(message)
  ) {
    return 'Unable to reach the sign-in service. Make sure local Supabase is running and try again.';
  }
  if (
    error.status === 429 ||
    /rate limit|security purposes|only request this after/i.test(message)
  ) {
    return 'Please wait 30 seconds before requesting another 6-digit code.';
  }
  return 'Could not send your sign-in code. Please check your email and try again.';
}

export function LoginForm({ nextPath = '/', compact = false, initialError = null }: LoginFormProps) {
  const router = useRouter();
  const safeNext = safeNextPath(nextPath);
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

  const emailId = useId();
  const otpId = useId();
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [embeddedWebView, setEmbeddedWebView] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  useEffect(() => {
    setEmbeddedWebView(isEmbeddedWebView(navigator.userAgent));
  }, []);

  useEffect(() => {
    if (!turnstileSiteKey || step !== 'email') return;

    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !window.turnstile || !turnstileContainerRef.current) return;
      if (turnstileWidgetIdRef.current) {
        window.turnstile.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
      turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: turnstileSiteKey,
        theme: 'auto',
        callback: (token) => {
          setCaptchaToken(token);
        },
        'expired-callback': () => {
          setCaptchaToken('');
        },
        'error-callback': () => {
          setCaptchaToken('');
        },
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]',
      );
      if (existingScript) {
        existingScript.addEventListener('load', mountWidget, { once: true });
      } else {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.addEventListener('load', mountWidget, { once: true });
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (window.turnstile && turnstileWidgetIdRef.current) {
        window.turnstile.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [step, turnstileSiteKey]);

  function resetTurnstile() {
    setCaptchaToken('');
    if (window.turnstile && turnstileWidgetIdRef.current) {
      window.turnstile.reset(turnstileWidgetIdRef.current);
    }
  }

  async function handleSendOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setErrorMessage('Please enter your email address.');
      return;
    }
    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Please wait a moment for security verification to complete.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          shouldCreateUser: true,
          ...(captchaToken ? { captchaToken } : {}),
        },
      });

      if (error) {
        resetTurnstile();
        setErrorMessage(formatOtpSendError(error));
        return;
      }

      setEmail(trimmedEmail);
      setOtp('');
      setStep('otp');
      setStatusMessage(`We sent a 6-digit code to ${trimmedEmail}.`);
    } catch {
      resetTurnstile();
      setErrorMessage('Unable to connect right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanToken = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanToken.length !== 6) {
      setErrorMessage('Please enter the 6-digit code from your email.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: cleanToken,
        type: 'email',
      });

      if (error) {
        setErrorMessage('That code did not match or has expired. Please try again.');
        return;
      }

      await fetch('/api/auth/bootstrap-admin', { method: 'POST' }).catch(() => null);
      router.replace(safeNext);
      router.refresh();
    } catch {
      setErrorMessage('Unable to verify your code right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setBusy(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) {
        setErrorMessage('Could not start Google Sign-In. Try the 6-digit email code instead.');
        setBusy(false);
      }
    } catch {
      setErrorMessage('Could not start Google Sign-In right now.');
      setBusy(false);
    }
  }

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border px-4 py-3 text-sm font-medium"
          style={{
            background: 'var(--gold-soft)',
            borderColor: 'var(--gold-ui)',
            color: 'var(--ink)',
          }}
        >
          {errorMessage}
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          className="rounded-2xl border px-4 py-3 text-sm"
          style={{
            background: 'var(--surface-2)',
            borderColor: 'var(--line)',
            color: 'var(--ink-soft)',
          }}
        >
          {statusMessage}
        </div>
      ) : null}

      {step === 'email' ? (
        <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor={emailId} className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Email address
            </label>
            <input
              id={emailId}
              name="email"
              type="email"
              autoComplete="email"
              required
              disabled={busy}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="min-h-[48px] w-full rounded-2xl border px-4 text-base outline-none transition"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
          </div>

          {turnstileSiteKey ? <div ref={turnstileContainerRef} className="min-h-[65px]" /> : null}

          <button
            type="submit"
            disabled={busy || (Boolean(turnstileSiteKey) && !captchaToken)}
            className="flex min-h-[52px] w-full items-center justify-center rounded-full px-6 text-base font-semibold transition active:scale-[0.98] disabled:opacity-60"
            style={{
              background: 'var(--action)',
              color: 'var(--action-ink)',
            }}
          >
            {busy ? 'Sending code…' : 'Send 6-digit sign-in code'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor={otpId} className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              6-digit sign-in code
            </label>
            <input
              id={otpId}
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              disabled={busy}
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="min-h-[54px] w-full rounded-2xl border px-4 text-center font-mono text-2xl font-bold tracking-[0.3em] outline-none"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex min-h-[52px] w-full items-center justify-center rounded-full px-6 text-base font-semibold transition active:scale-[0.98] disabled:opacity-60"
            style={{
              background: 'var(--action)',
              color: 'var(--action-ink)',
            }}
          >
            {busy ? 'Signing in…' : 'Verify & Sign In'}
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep('email');
                setOtp('');
                setStatusMessage(null);
                setErrorMessage(null);
              }}
              className="min-h-[44px] px-3 text-sm font-semibold underline underline-offset-4"
              style={{ color: 'var(--action-outline)' }}
            >
              Use a different email
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep('email');
                setOtp('');
                setStatusMessage('Request a fresh 6-digit code below.');
                setErrorMessage(null);
              }}
              className="min-h-[44px] px-3 text-sm font-semibold underline underline-offset-4"
              style={{ color: 'var(--action-outline)' }}
            >
              Resend code
            </button>
          </div>
        </form>
      )}

      {step === 'email' ? (
        <>
          <div className="flex items-center gap-3">
            <span className="h-px flex-1" style={{ background: 'var(--line)' }} />
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--muted)' }}>
              or
            </span>
            <span className="h-px flex-1" style={{ background: 'var(--line)' }} />
          </div>

          {embeddedWebView ? (
            <div
              role="note"
              className="rounded-2xl border px-4 py-3 text-sm leading-relaxed"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--ink-soft)',
              }}
            >
              <strong style={{ color: 'var(--ink)' }}>Inside a chat browser?</strong> Google blocks sign-in inside
              WhatsApp, Messenger, and Instagram browsers. Enter your email above for a 6-digit sign-in code right
              here, or tap <strong style={{ color: 'var(--ink)' }}>Open in Safari / Chrome</strong> to use Google.
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-full border px-6 text-base font-semibold transition active:scale-[0.98] disabled:opacity-60"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              Continue with Google
            </button>
          )}
        </>
      ) : null}
    </div>
  );
}
