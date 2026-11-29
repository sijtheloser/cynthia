'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { deleteMyAccountAction, updatePreferencesAction } from '@/app/(reader)/account/actions';
import { getReaderStepStorageKey, purgeClientSessionData } from '@/lib/offline/purge';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export type ThemePref = 'system' | 'light' | 'dark';

const READER_SCALES = [0.9, 1, 1.15, 1.3] as const;
const SCALE_LABELS = ['Compact', 'Default', 'Large', 'Extra Large'] as const;

export interface AccountSettingsProps {
  userId: string;
  email: string;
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
  displayName,
  role,
  initialReaderStep,
  initialThemePref,
}: AccountSettingsProps) {
  const router = useRouter();
  const [readerStep, setReaderStep] = useState(initialReaderStep);
  const [themePref, setThemePref] = useState<ThemePref>(initialThemePref);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

      <section className="card-surface p-5 space-y-2">
        <p className="eyebrow">Signed In</p>
        {displayName ? (
          <p className="font-serif-display text-xl font-semibold" style={{ color: 'var(--ink)' }}>
            {displayName}
          </p>
        ) : null}
        <p className="text-sm break-all" style={{ color: 'var(--ink-soft)' }}>
          {email}
        </p>
        {role === 'admin' ? (
          <div className="pt-2">
            <Link
              href="/admin"
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
            >
              Open Curator Admin
            </Link>
          </div>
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
