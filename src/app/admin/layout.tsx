import Link from 'next/link';
import type { ReactNode } from 'react';
import { ReaderPrefsSync, type ThemePreference } from '@/components/reader/ReaderPrefsSync';
import { requireAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const { supabase, user } = await requireAdmin();

  const { data: profile } = await supabase
    .from('profiles')
    .select('email, display_name, reader_step, theme_pref')
    .eq('id', user.id)
    .maybeSingle();

  const rawStep = profile?.reader_step ?? 1;
  const readerStep = Number.isInteger(rawStep) && rawStep >= 0 && rawStep <= 3 ? rawStep : 1;
  const rawTheme = profile?.theme_pref;
  const themePref: ThemePreference =
    rawTheme === 'light' || rawTheme === 'dark' ? rawTheme : 'system';
  const accountEmail = profile?.email || user.email || '';

  return (
    <div className="admin-shell px-5 py-5 space-y-6">
      <ReaderPrefsSync userId={user.id} readerStep={readerStep} themePref={themePref} />

      <header
        className="card-surface p-4 sm:p-5 space-y-4"
        style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-bold"
              style={{ background: 'var(--royal)', color: 'var(--gold)' }}
              aria-hidden="true"
            >
              ✝
            </span>
            <div>
              <p className="eyebrow">Curator Studio</p>
              <p
                className="font-serif-display text-xl font-semibold leading-tight"
                style={{ color: 'var(--ink)' }}
              >
                SAINTLY
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {accountEmail ? (
              <span className="text-xs font-medium break-all" style={{ color: 'var(--muted)' }}>
                {accountEmail}
              </span>
            ) : null}
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--action-outline)',
              }}
            >
              Reader View
            </Link>
          </div>
        </div>

        <nav aria-label="Admin navigation" className="flex flex-wrap gap-2">
          <Link
            href="/admin"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Overview
          </Link>
          <Link
            href="/admin/saints"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Saints
          </Link>
          <Link
            href="/admin/prayers"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Daily Prayers
          </Link>
          <Link
            href="/admin/novenas"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Novenas
          </Link>
        </nav>
      </header>

      {children}
    </div>
  );
}
