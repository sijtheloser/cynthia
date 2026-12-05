'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import {
  changePasswordAction,
  deleteMyAccountAction,
  updatePreferencesAction,
  updateProfileNamesAction,
} from '@/app/(reader)/account/actions';
import { PasswordChecklist } from '@/components/auth/PasswordChecklist';
import {
  evaluatePasswordChecklist,
  formatFullName,
  getUserInitials,
  PASSWORD_MAX_LENGTH,
} from '@/lib/auth/password-schemas';
import { getReaderStepStorageKey, purgeClientSessionData } from '@/lib/offline/purge';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export type ThemePref = 'system' | 'light' | 'dark';

const READER_SCALES = [0.9, 1, 1.15, 1.3] as const;
const SCALE_LABELS = ['Compact', 'Default', 'Large', 'Extra Large'] as const;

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

export interface AccountSettingsProps {
  userId: string;
  email: string;
  firstName?: string;
  lastName?: string;
  displayName: string | null;
  role: 'user' | 'admin';
  initialReaderStep: number;
  initialThemePref: ThemePref;
}

function applyThemeToDocument(pref: ThemePref) {
  const root = document.documentElement;
  if (pref === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', pref);
  }

  const resolvedDark =
    pref === 'dark' ||
    (pref === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.name = 'theme-color';
    document.head.appendChild(themeMeta);
  }
  themeMeta.content = resolvedDark ? '#081830' : '#f5f8fc';
}

export function AccountSettings({
  userId,
  email,
  firstName = '',
  lastName = '',
  displayName,
  role,
  initialReaderStep,
  initialThemePref,
}: AccountSettingsProps) {
  const router = useRouter();
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

  const firstNameId = useId();
  const lastNameId = useId();
  const currentPasswordId = useId();
  const changePasswordPanelId = useId();

  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const [savedFirstName, setSavedFirstName] = useState(firstName);
  const [savedLastName, setSavedLastName] = useState(lastName);
  const [draftFirstName, setDraftFirstName] = useState(firstName);
  const [draftLastName, setDraftLastName] = useState(lastName);
  const [savingName, setSavingName] = useState(false);

  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [readerStep, setReaderStep] = useState(initialReaderStep);
  const [themePref, setThemePref] = useState<ThemePref>(initialThemePref);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!showChangePassword || !turnstileSiteKey) return;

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
  }, [showChangePassword, turnstileSiteKey]);

  function resetTurnstile() {
    setCaptchaToken('');
    const turnstile = getTurnstileApi();
    if (turnstile && turnstileWidgetIdRef.current) {
      turnstile.reset(turnstileWidgetIdRef.current);
    }
  }

  function resetChangePasswordForm() {
    setCurrentPassword('');
    setShowCurrentPassword(false);
    setNewPassword('');
    setConfirmNewPassword('');
    resetTurnstile();
  }

  const fullName = formatFullName(savedFirstName, savedLastName, displayName);
  const initials = getUserInitials(savedFirstName, savedLastName, displayName);
  const passwordChecklist = evaluatePasswordChecklist(newPassword, confirmNewPassword);

  const trimmedDraftFirst = draftFirstName.trim();
  const trimmedDraftLast = draftLastName.trim();
  const nameChanged =
    trimmedDraftFirst !== savedFirstName.trim() || trimmedDraftLast !== savedLastName.trim();
  const canSaveName = Boolean(trimmedDraftFirst && trimmedDraftLast && nameChanged && !savingName);

  async function handleSaveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmedDraftFirst || !trimmedDraftLast) {
      setErrorMessage('Please enter both your first and last name.');
      return;
    }

    setSavingName(true);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const result = await updateProfileNamesAction({
        firstName: trimmedDraftFirst,
        lastName: trimmedDraftLast,
      });

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setSavedFirstName(result.firstName);
      setSavedLastName(result.lastName);
      setDraftFirstName(result.firstName);
      setDraftLastName(result.lastName);
      setFeedback('Your name has been updated.');
      router.refresh();
    } catch {
      setErrorMessage('Unable to save your name right now. Please try again.');
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!currentPassword || !passwordChecklist.allRulesMet || !passwordChecklist.passwordsMatch) {
      return;
    }

    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Please wait a moment for security verification to complete.');
      return;
    }

    setChangingPassword(true);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const result = await changePasswordAction({
        currentPassword,
        password: newPassword,
        confirmPassword: confirmNewPassword,
        ...(captchaToken ? { captchaToken } : {}),
      });

      if (!result.ok) {
        resetTurnstile();
        setErrorMessage(result.error);
        return;
      }

      resetChangePasswordForm();
      setShowChangePassword(false);
      setFeedback('Password updated successfully.');
    } catch {
      resetTurnstile();
      setErrorMessage('Unable to update your password right now. Please try again.');
    } finally {
      setChangingPassword(false);
    }
  }

  async function savePreferences(nextStep: number, nextTheme: ThemePref) {
    setReaderStep(nextStep);
    setThemePref(nextTheme);
    setSaving(true);
    setErrorMessage(null);
    setFeedback(null);

    document.documentElement.style.setProperty('--reader-scale', String(READER_SCALES[nextStep] ?? 1));
    applyThemeToDocument(nextTheme);

    try {
      localStorage.setItem(getReaderStepStorageKey(userId), String(nextStep));
    } catch {
      // Ignore storage errors in private browsing mode.
    }

    const result = await updatePreferencesAction({ readerStep: nextStep, themePref: nextTheme });
    setSaving(false);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    setFeedback('Preferences saved.');
  }

  async function handleSignOut() {
    setSigningOut(true);
    setErrorMessage(null);
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
    } catch {
      // Always purge local caches even if network signOut is unreachable.
    } finally {
      await purgeClientSessionData();
      router.replace('/login');
      router.refresh();
    }
  }

  async function handleDeleteAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deleteText.trim() !== 'DELETE') {
      setErrorMessage('Type DELETE exactly to permanently remove your account.');
      return;
    }

    setDeleting(true);
    setErrorMessage(null);
    const result = await deleteMyAccountAction({ confirm: 'DELETE' });
    if (!result.ok) {
      setDeleting(false);
      setErrorMessage(result.error);
      return;
    }

    await purgeClientSessionData();
    router.replace('/login');
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border px-4 py-3 text-sm font-medium"
          style={{ background: 'var(--gold-soft)', borderColor: 'var(--gold-ui)', color: 'var(--ink)' }}
        >
          {errorMessage}
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className="rounded-2xl border px-4 py-3 text-sm"
          style={{ background: 'var(--surface-2)', borderColor: 'var(--line)', color: 'var(--ink-soft)' }}
        >
          {feedback}
        </div>
      ) : null}

      <section className="card-surface p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full border text-base font-semibold tracking-wide"
            style={
              initials
                ? {
                    background: 'var(--royal)',
                    borderColor: 'var(--royal)',
                    color: 'var(--royal-ink)',
                  }
                : {
                    background: 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }
            }
          >
            {initials || (
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="8.5" r="3.5" />
                <path d="M5.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
              </svg>
            )}
          </span>
          <div className="min-w-0">
            <p className="eyebrow">Signed In</p>
            {fullName ? (
              <p className="font-serif-display truncate text-xl font-semibold" style={{ color: 'var(--ink)' }}>
                {fullName}
              </p>
            ) : null}
            <p className="text-sm break-all" style={{ color: 'var(--ink-soft)' }}>
              {email}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveName}
          className="space-y-3 border-t pt-4"
          style={{ borderColor: 'var(--line)' }}
          noValidate
        >
          <p className="eyebrow">Your Name</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor={firstNameId} className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                First Name
              </label>
              <input
                id={firstNameId}
                name="firstName"
                type="text"
                autoComplete="given-name"
                maxLength={60}
                required
                disabled={savingName}
                value={draftFirstName}
                onChange={(event) => setDraftFirstName(event.target.value)}
                placeholder="Maria"
                className="min-h-[48px] w-full rounded-2xl border px-4 text-base outline-none transition"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={lastNameId} className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                Last Name
              </label>
              <input
                id={lastNameId}
                name="lastName"
                type="text"
                autoComplete="family-name"
                maxLength={60}
                required
                disabled={savingName}
                value={draftLastName}
                onChange={(event) => setDraftLastName(event.target.value)}
                placeholder="Santos"
                className="min-h-[48px] w-full rounded-2xl border px-4 text-base outline-none transition"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!canSaveName}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-60"
            style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
          >
            {savingName ? 'Saving name…' : 'Save name'}
          </button>
        </form>

        {role === 'admin' ? (
          <div className="border-t pt-3" style={{ borderColor: 'var(--line)' }}>
            <Link
              href="/admin"
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--action-outline)',
                color: 'var(--action-outline)',
              }}
            >
              Open Curator Admin
            </Link>
          </div>
        ) : null}
      </section>

      <section className="card-surface p-5 space-y-4">
        <button
          type="button"
          aria-expanded={showChangePassword}
          aria-controls={changePasswordPanelId}
          onClick={() => {
            setErrorMessage(null);
            setShowChangePassword((prev) => {
              if (prev) {
                resetChangePasswordForm();
              }
              return !prev;
            });
          }}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 text-left"
        >
          <div className="space-y-0.5">
            <p className="eyebrow">Security</p>
            <p className="text-base font-semibold" style={{ color: 'var(--ink)' }}>
              Change password
            </p>
          </div>
          <span className="text-sm font-semibold" style={{ color: 'var(--action-outline)' }}>
            {showChangePassword ? 'Hide' : 'Update'}
          </span>
        </button>

        {showChangePassword ? (
          <form
            id={changePasswordPanelId}
            onSubmit={handleChangePassword}
            className="space-y-4 border-t pt-4"
            style={{ borderColor: 'var(--line)' }}
            noValidate
          >
            <div className="space-y-1.5">
              <label
                htmlFor={currentPasswordId}
                className="block text-sm font-semibold"
                style={{ color: 'var(--ink)' }}
              >
                Current password
              </label>
              <div className="relative flex items-center">
                <input
                  id={currentPasswordId}
                  name="currentPassword"
                  type={showCurrentPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  maxLength={PASSWORD_MAX_LENGTH}
                  required
                  disabled={changingPassword}
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="min-h-[48px] w-full rounded-2xl border pl-4 pr-14 text-base outline-none transition"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
                <button
                  type="button"
                  disabled={changingPassword}
                  onClick={() => setShowCurrentPassword((prev) => !prev)}
                  aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                  aria-pressed={showCurrentPassword}
                  className="absolute right-1 top-1/2 flex h-11 w-11 min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-xl transition disabled:opacity-50"
                  style={{ color: 'var(--muted)' }}
                >
                  <EyeIcon open={showCurrentPassword} />
                </button>
              </div>
            </div>

            <PasswordChecklist
              password={newPassword}
              confirmPassword={confirmNewPassword}
              onPasswordChange={setNewPassword}
              onConfirmPasswordChange={setConfirmNewPassword}
              passwordLabel="New password"
              confirmLabel="Confirm new password"
              disabled={changingPassword}
            />

            {turnstileSiteKey ? <div ref={turnstileContainerRef} className="min-h-[65px]" /> : null}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={changingPassword}
                onClick={() => {
                  resetChangePasswordForm();
                  setShowChangePassword(false);
                }}
                className="min-h-[48px] flex-1 rounded-full border px-4 text-sm font-semibold disabled:opacity-50"
                style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  changingPassword ||
                  !currentPassword ||
                  !passwordChecklist.allRulesMet ||
                  !passwordChecklist.passwordsMatch ||
                  (Boolean(turnstileSiteKey) && !captchaToken)
                }
                className="min-h-[48px] flex-1 rounded-full px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-60"
                style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
              >
                {changingPassword ? 'Updating…' : 'Update password'}
              </button>
            </div>
          </form>
        ) : null}
      </section>

      <section className="card-surface p-5 space-y-4">
        <div className="space-y-2">
          <p className="eyebrow">Appearance</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Theme">
            {(['system', 'light', 'dark'] as const).map((option) => {
              const selected = themePref === option;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={saving}
                  aria-pressed={selected}
                  onClick={() => void savePreferences(readerStep, option)}
                  className="min-h-[44px] rounded-full border px-3 text-sm font-semibold capitalize transition"
                  style={{
                    background: selected ? 'var(--action)' : 'var(--surface-2)',
                    color: selected ? 'var(--action-ink)' : 'var(--ink)',
                    borderColor: selected ? 'var(--action)' : 'var(--line)',
                  }}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
          <p className="eyebrow">Reading Text Size</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Default reader text size">
            {READER_SCALES.map((_, stepIndex) => {
              const selected = readerStep === stepIndex;
              return (
                <button
                  key={SCALE_LABELS[stepIndex]}
                  type="button"
                  disabled={saving}
                  aria-pressed={selected}
                  onClick={() => void savePreferences(stepIndex, themePref)}
                  className="min-h-[44px] rounded-full border px-3 text-xs font-semibold transition"
                  style={{
                    background: selected ? 'var(--action)' : 'var(--surface-2)',
                    color: selected ? 'var(--action-ink)' : 'var(--ink)',
                    borderColor: selected ? 'var(--action)' : 'var(--line)',
                  }}
                >
                  {SCALE_LABELS[stepIndex]}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="card-surface p-5 space-y-3">
        <button
          type="button"
          disabled={signingOut || deleting}
          onClick={() => void handleSignOut()}
          className="flex min-h-[52px] w-full items-center justify-center rounded-full border px-6 text-base font-semibold transition active:scale-[0.98] disabled:opacity-60"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--action-outline)',
            color: 'var(--action-outline)',
          }}
        >
          {signingOut ? 'Signing out…' : 'Sign Out'}
        </button>

        {!showDeleteConfirm ? (
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="flex min-h-[44px] w-full items-center justify-center text-sm font-semibold underline underline-offset-4"
            style={{ color: 'var(--muted)' }}
          >
            Delete My Account &amp; Data
          </button>
        ) : (
          <form onSubmit={handleDeleteAccount} className="space-y-3 rounded-2xl border p-4" style={{ borderColor: 'var(--line)' }}>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
              This permanently removes your account, favourites, and private novena intentions. Type{' '}
              <strong style={{ color: 'var(--ink)' }}>DELETE</strong> to confirm.
            </p>
            <input
              type="text"
              aria-label="Type DELETE to confirm"
              value={deleteText}
              onChange={(event) => setDeleteText(event.target.value)}
              placeholder="DELETE"
              className="min-h-[48px] w-full rounded-2xl border px-4 text-sm outline-none"
              style={{ background: 'var(--surface)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeleteText('');
                }}
                className="min-h-[44px] flex-1 rounded-full border px-4 text-sm font-semibold"
                style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deleting || deleteText.trim() !== 'DELETE'}
                className="min-h-[44px] flex-1 rounded-full px-4 text-sm font-semibold disabled:opacity-50"
                style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
              >
                {deleting ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
