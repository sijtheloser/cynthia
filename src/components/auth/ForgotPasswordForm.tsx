'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import {
  completePasswordResetAction,
  requestPasswordResetCodeAction,
  verifyPasswordResetCodeAction,
} from '@/app/(auth)/forgot-password/actions';
import { PasswordChecklist } from '@/components/auth/PasswordChecklist';
import { evaluatePasswordChecklist } from '@/lib/auth/password-schemas';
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

export type ForgotPasswordStep = 'email' | 'verify' | 'password';

export interface ForgotPasswordFormProps {
  nextPath?: string;
  initialEmail?: string;
}

const RESET_STEPS: ReadonlyArray<{ id: ForgotPasswordStep; label: string }> = [
  { id: 'email', label: '1. Email' },
  { id: 'verify', label: '2. Verify Code' },
  { id: 'password', label: '3. New Password' },
];

export function ForgotPasswordForm({
  nextPath = '/',
  initialEmail = '',
}: ForgotPasswordFormProps) {
  const router = useRouter();
  const safeNext = safeNextPath(nextPath);
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

  const emailId = useId();
  const otpId = useId();

  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const [step, setStep] = useState<ForgotPasswordStep>('email');
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notFoundEmail, setNotFoundEmail] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState<number>(0);

  const isCoolingDown = resendSeconds > 0;

  useEffect(() => {
    if (step !== 'verify' || !isCoolingDown) return;

    const timer = window.setInterval(() => {
      setResendSeconds((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [step, isCoolingDown]);

  useEffect(() => {
    if (!turnstileSiteKey || (step !== 'email' && step !== 'verify')) return;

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
  }, [step, turnstileSiteKey]);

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

  function buildLoginHref(emailForLogin?: string): string {
    const query = new URLSearchParams();
    const cleanedEmail = emailForLogin?.trim();
    if (cleanedEmail) {
      query.set('email', cleanedEmail);
    }
    if (safeNext !== '/') {
      query.set('next', safeNext);
    }
    const serialized = query.toString();
    return serialized ? `/login?${serialized}` : '/login';
  }

  const checklist = evaluatePasswordChecklist(password, confirmPassword);
  const currentStepIndex = RESET_STEPS.findIndex((item) => item.id === step);

  async function handleRequestCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Please wait a moment for security verification to complete.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setNotFoundEmail(null);

    try {
      const result = await requestPasswordResetCodeAction({
        email,
        ...(captchaToken ? { captchaToken } : {}),
      });

      if (!result.ok) {
        resetTurnstile();
        if (result.code === 'ACCOUNT_NOT_FOUND') {
          setNotFoundEmail(result.email ?? email.trim().toLowerCase());
        }
        setErrorMessage(result.error);
        return;
      }

      setEmail(result.email);
      setOtp('');
      setCaptchaToken('');
      setResendSeconds(30);
      setStep('verify');
    } catch {
      resetTurnstile();
      setErrorMessage('Unable to connect right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanToken = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanToken.length !== 6) {
      setErrorMessage('Please enter the 6-digit code from your email.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);

    try {
      const result = await verifyPasswordResetCodeAction({
        email,
        token: cleanToken,
      });

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setEmail(result.email);
      setStatusMessage(null);
      setErrorMessage(null);
      setStep('password');
    } catch {
      setErrorMessage('Unable to verify your code right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResendCode() {
    if (busy || resendSeconds > 0) return;
    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Please wait a moment for security verification to complete.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);

    try {
      const result = await requestPasswordResetCodeAction({
        email,
        ...(captchaToken ? { captchaToken } : {}),
      });

      resetTurnstile();

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setOtp('');
      setResendSeconds(30);
      setStatusMessage('A fresh 6-digit reset code has been sent.');
    } catch {
      resetTurnstile();
      setErrorMessage('Unable to resend your code right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!checklist.allRulesMet || !checklist.passwordsMatch) {
      return;
    }

    setBusy(true);
    setErrorMessage(null);

    try {
      const result = await completePasswordResetAction({
        password,
        confirmPassword,
        nextPath: safeNext,
      });

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      router.replace(result.redirectTo);
      router.refresh();
    } catch {
      setErrorMessage('Unable to save your new password right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const loginHref = buildLoginHref(email.trim() || undefined);

  return (
    <div className="space-y-5">
      <ol
        aria-label="Password reset steps"
        className="grid grid-cols-3 gap-2 rounded-2xl border p-2 text-center text-xs font-semibold"
        style={{
          background: 'var(--surface-2)',
          borderColor: 'var(--line)',
        }}
      >
        {RESET_STEPS.map((item, index) => {
          const isCurrent = item.id === step;
          const isCompleted = index < currentStepIndex;

          return (
            <li
              key={item.id}
              aria-current={isCurrent ? 'step' : undefined}
              className="rounded-xl px-2 py-2 transition-colors"
              style={
                isCurrent
                  ? {
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                      boxShadow: 'var(--shadow-sm)',
                    }
                  : {
                      color: isCompleted ? 'var(--ok)' : 'var(--muted)',
                    }
              }
            >
              {item.label}
            </li>
          );
        })}
      </ol>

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
          {notFoundEmail ? (
            <Link
              href={buildRegisterHref(notFoundEmail)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--action)',
                color: 'var(--action-ink)',
              }}
            >
              Create an account
            </Link>
          ) : null}
        </div>
      ) : null}

      {step === 'email' ? (
        <form onSubmit={handleRequestCode} className="space-y-4" noValidate>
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
            {busy ? 'Sending code…' : 'Send 6-digit reset code'}
          </button>

          <p className="flex flex-wrap items-center justify-center gap-1 pt-1 text-sm" style={{ color: 'var(--muted)' }}>
            <span>Remembered your password?</span>
            <Link
              href={loginHref}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 font-semibold underline underline-offset-4"
              style={{ color: 'var(--action-outline)' }}
            >
              Back to sign in
            </Link>
          </p>
        </form>
      ) : null}

      {step === 'verify' ? (
        <form onSubmit={handleVerifyCode} className="space-y-4" noValidate>
          <div
            role="status"
            className="space-y-1 rounded-2xl border px-4 py-3 text-sm"
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--line)',
              color: 'var(--ink-soft)',
            }}
          >
            <p>
              We sent a 6-digit reset code to <strong style={{ color: 'var(--ink)' }}>{email}</strong>.
            </p>
            {statusMessage ? (
              <p className="font-medium" style={{ color: 'var(--ok)' }}>
                {statusMessage}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label htmlFor={otpId} className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              6-digit reset code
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
            {busy ? 'Verifying…' : 'Verify code'}
          </button>

          {turnstileSiteKey ? <div ref={turnstileContainerRef} className="min-h-[65px]" /> : null}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep('email');
                setOtp('');
                setStatusMessage(null);
                setErrorMessage(null);
                setNotFoundEmail(null);
                setCaptchaToken('');
              }}
              className="min-h-[44px] px-3 text-sm font-semibold underline underline-offset-4 disabled:opacity-60"
              style={{ color: 'var(--action-outline)' }}
            >
              Change email
            </button>

            <button
              type="button"
              disabled={busy || resendSeconds > 0 || (Boolean(turnstileSiteKey) && !captchaToken)}
              onClick={handleResendCode}
              className="min-h-[44px] px-3 text-sm font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-60"
              style={{ color: 'var(--action-outline)' }}
            >
              {resendSeconds > 0 ? `Resend code (${resendSeconds}s)` : 'Resend code'}
            </button>
          </div>
        </form>
      ) : null}

      {step === 'password' ? (
        <form onSubmit={handleCompleteReset} className="space-y-4" noValidate>
          <div
            className="flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm"
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <svg
              viewBox="0 0 20 20"
              className="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ color: 'var(--ok)' }}
            >
              <path d="M4.5 10.5l3.5 3.5 7.5-8" />
            </svg>
            <span>
              Email verified: <strong>{email}</strong>
            </span>
          </div>

          <PasswordChecklist
            password={password}
            confirmPassword={confirmPassword}
            onPasswordChange={setPassword}
            onConfirmPasswordChange={setConfirmPassword}
            passwordLabel="New password"
            confirmLabel="Confirm new password"
            disabled={busy}
          />

          <button
            type="submit"
            disabled={busy || !checklist.allRulesMet || !checklist.passwordsMatch}
            className="flex min-h-[52px] w-full items-center justify-center rounded-full px-6 text-base font-semibold transition active:scale-[0.98] disabled:opacity-60"
            style={{
              background: 'var(--action)',
              color: 'var(--action-ink)',
            }}
          >
            {busy ? 'Saving password…' : 'Save new password & sign in'}
          </button>
        </form>
      ) : null}
    </div>
  );
}
