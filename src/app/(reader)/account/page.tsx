import Link from 'next/link';
import { AccountSettings, type ThemePref } from '@/components/reader/AccountSettings';
import { requireUser } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const { supabase, user } = await requireUser('/account');

  const { data: profile } = await supabase
    .from('profiles')
    .select('email, first_name, last_name, display_name, role, reader_step, theme_pref')
    .eq('id', user.id)
    .maybeSingle();

  const role = profile?.role === 'admin' ? 'admin' : 'user';
  const themePref: ThemePref =
    profile?.theme_pref === 'light' || profile?.theme_pref === 'dark' ? profile.theme_pref : 'system';

  return (
    <div className="app-shell px-5 py-6">
      <header className="flex items-center justify-between gap-3 pb-5">
        <Link
          href="/"
          aria-label="Back to Today"
          className="grid h-11 w-11 place-items-center rounded-full border"
          style={{ background: 'var(--surface)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          ←
        </Link>
        <h1 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
          Account
        </h1>
        <span className="h-11 w-11" aria-hidden="true" />
      </header>

      <AccountSettings
        userId={user.id}
        email={profile?.email || user.email || ''}
        firstName={profile?.first_name ?? ''}
        lastName={profile?.last_name ?? ''}
        displayName={profile?.display_name ?? null}
        role={role}
        initialReaderStep={profile?.reader_step ?? 1}
        initialThemePref={themePref}
      />
    </div>
  );
}
