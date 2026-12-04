'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { loginWithPasswordAction } from '@/app/(auth)/login/actions';
import { PASSWORD_MAX_LENGTH } from '@/lib/auth/password-schemas';
import { safeNextPath } from '@/lib/auth/safe-next-path';

interface TurnstileWidgetApi {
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

function getTurnstileApi(): TurnstileWidgetApi | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as { turnstile?: TurnstileWidgetApi }).turnstile;
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a3 3 0 0 0 4.2 4.2" />
      <path d="M9.9 5.3A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17.2 17.2 0 0 1-3.1 4" />
      <path d="M6.6 6.6A17.6 17.6 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9.9 9.9 0 0 0 4.6-1.1" />
    </svg>
  );
}

type LoginCalloutState =
  | { code: 'ACCOUNT_NOT_FOUND'; email: string }
  | { code: 'REGISTRATION_INCOMPLETE'; email: string }
  | { code: 'INVALID_PASSWORD'; email: string }
  | null;

export interface LoginFormProps {
  nextPath?: string;
  initialEmail?: string;
  initialError?: string | null;
}

export function LoginForm({
  nextPath = '/',
  initialEmail = '',
  initialError = null,
}: LoginFormProps) {
  const router = useRouter();
  const safeNext = safeNextPath(nextPath);
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

  const emailId = useId();
  const passwordId = useId();

  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [calloutState, setCalloutState] = useState<LoginCalloutState>(null);

  useEffect(() => {
    if (!turnstileSiteKey) return;

    let cancelled = false;

    const mountWidget = () => {
      const turnstile = getTurnstileApi();
      if (cancelled || !turnstile || !turnstileContainerRef.current) return;
      if (turnstileWidgetIdRef.current) {
        turnstile.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
      turnstileWidgetIdRef.current = turnstile.render(turnstileContainerRef.current, {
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

    if (getTurnstileApi()) {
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
      const turnstile = getTurnstileApi();
      if (turnstile && turnstileWidgetIdRef.current) {
        turnstile.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [turnstileSiteKey]);

  function resetTurnstile() {
    setCaptchaToken('');
    const turnstile = getTurnstileApi();
    if (turnstile && turnstileWidgetIdRef.current) {
      turnstile.reset(turnstileWidgetIdRef.current);
    }
  }

  function buildRegisterHref(emailForRegister?: string): string {
    const query = new URLSearchParams();
    const cleanedEmail = emailForRegister?.trim();
    if (cleanedEmail) {
      query.set('email', cleanedEmail);
    }
    if (safeNext !== '/') {
      query.set('next', safeNext);
    }
    const serialized = query.toString();
    return serialized ? `/register?${serialized}` : '/register';
  }

  function buildForgotHref(emailForReset?: string): string {
    const query = new URLSearchParams();
    const cleanedEmail = emailForReset?.trim();
    if (cleanedEmail) {
      query.set('email', cleanedEmail);
    }
    if (safeNext !== '/') {
      query.set('next', safeNext);
    }
    const serialized = query.toString();
    return serialized ? `/forgot-password?${serialized}` : '/forgot-password';
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Please wait a moment for security verification to complete.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setCalloutState(null);

    try {
      const result = await loginWithPasswordAction({
        email,
        password,
        nextPath: safeNext,
        ...(captchaToken ? { captchaToken } : {}),
      });

      if (!result.ok) {
        resetTurnstile();
        const fallbackEmail = email.trim().toLowerCase();
        if (result.code === 'ACCOUNT_NOT_FOUND') {
          setCalloutState({ code: 'ACCOUNT_NOT_FOUND', email: result.email ?? fallbackEmail });
        } else if (result.code === 'REGISTRATION_INCOMPLETE') {
          setCalloutState({
            code: 'REGISTRATION_INCOMPLETE',
            email: result.email ?? fallbackEmail,
          });
        } else if (result.code === 'INVALID_PASSWORD') {
          setCalloutState({ code: 'INVALID_PASSWORD', email: fallbackEmail });
        }
        setErrorMessage(result.error);
        return;
      }

      router.replace(result.redirectTo);
      router.refresh();
    } catch {
      resetTurnstile();
      setErrorMessage('Unable to connect right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const forgotPasswordHref = buildForgotHref(email.trim() || undefined);
  const registerFooterHref = buildRegisterHref();

  return (
    <div className="space-y-5">
      {errorMessage ? (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border px-4 py-3 text-sm font-medium"
          style={{
            background: 'var(--gold-soft)',
            borderColor: 'var(--gold-ui)',
            color: 'var(--ink)',
          }}
        >
          <p>{errorMessage}</p>
          {calloutState?.code === 'ACCOUNT_NOT_FOUND' ? (
            <Link
              href={buildRegisterHref(calloutState.email)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--action)',
                color: 'var(--action-ink)',
              }}
            >
              Create an account
            </Link>
          ) : null}
          {calloutState?.code === 'REGISTRATION_INCOMPLETE' ? (
            <Link
              href={buildRegisterHref(calloutState.email)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--action)',
                color: 'var(--action-ink)',
              }}
            >
              Finish account setup
            </Link>
          ) : null}
          {calloutState?.code === 'INVALID_PASSWORD' ? (
            <Link
              href={buildForgotHref(calloutState.email)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--action-outline)',
                color: 'var(--action-outline)',
              }}
            >
              Reset password
            </Link>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={passwordId} className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Password
            </label>
            <Link
              href={forgotPasswordHref}
              className="inline-flex min-h-[44px] min-w-[44px] items-center px-1 text-sm font-semibold underline underline-offset-4"
              style={{ color: 'var(--action-outline)' }}
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative flex items-center">
            <input
              id={passwordId}
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              maxLength={PASSWORD_MAX_LENGTH}
              required
              disabled={busy}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="min-h-[48px] w-full rounded-2xl border pl-4 pr-14 text-base outline-none transition"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 flex h-11 w-11 min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-xl transition disabled:opacity-50"
              style={{ color: 'var(--muted)' }}
            >
              <EyeIcon open={showPassword} />
            </button>
          </div>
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
          {busy ? 'Signing in…' : 'Sign In'}
        </button>

        <p className="flex flex-wrap items-center justify-center gap-1 pt-1 text-sm" style={{ color: 'var(--muted)' }}>
          <span>New to SAINTLY?</span>
          <Link
            href={registerFooterHref}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 font-semibold underline underline-offset-4"
            style={{ color: 'var(--action-outline)' }}
          >
            Create account
          </Link>
        </p>
      </form>
    </div>
  );
}
