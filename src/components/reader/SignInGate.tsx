import Link from 'next/link';
import { SAINTLY_PILLARS } from '@/components/reader/LandingPage';
import { safeNextPath } from '@/lib/auth/safe-next-path';

export interface SignInGateProps {
  nextPath: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string | null;
}

export function SignInGate({
  nextPath,
  eyebrow = 'Welcome to SAINTLY',
  title = 'Sign in to read & pray',
  subtitle = 'Sign in or create a free SAINTLY account to read full biographies, daily prayers, and nine-day novenas.',
}: SignInGateProps) {
  const safeNext = safeNextPath(nextPath);
  const loginHref = safeNext === '/' ? '/login' : `/login?next=${encodeURIComponent(safeNext)}`;
  const registerHref =
    safeNext === '/' ? '/register' : `/register?next=${encodeURIComponent(safeNext)}`;

  return (
    <div className="app-shell flex min-h-[100dvh] flex-col justify-between px-5 py-8">
      <div className="space-y-6">
        <header className="border-b pb-4" style={{ borderColor: 'var(--line)' }}>
          <Link href="/" className="inline-flex min-h-[44px] items-center gap-3">
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold"
              style={{ background: 'var(--royal)', color: 'var(--gold)' }}
              aria-hidden="true"
            >
              ✝
            </span>
            <span
              className="font-serif-display text-2xl font-semibold tracking-tight"
              style={{ color: 'var(--ink)' }}
            >
              SAINTLY
            </span>
          </Link>
        </header>

        <section className="space-y-2.5">
          <p className="eyebrow">{eyebrow}</p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            {title}
          </h1>
          {subtitle ? (
            <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
              {subtitle}
            </p>
          ) : null}
        </section>

        <section className="card-surface p-5 space-y-3" aria-label="Account actions">
          <Link
            href={loginHref}
            className="flex min-h-[48px] min-w-[44px] w-full items-center justify-center rounded-xl px-5 text-base font-semibold transition active:scale-[0.99]"
            style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
          >
            Sign In
          </Link>
          <Link
            href={registerHref}
            className="flex min-h-[48px] min-w-[44px] w-full items-center justify-center rounded-xl border px-5 text-base font-semibold transition active:scale-[0.99]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--action-outline)',
              color: 'var(--action-outline)',
            }}
          >
            Create Account
          </Link>
        </section>

        <section className="card-surface p-5 space-y-3" aria-labelledby="gate-overview-heading">
          <h2
            id="gate-overview-heading"
            className="font-serif-display text-xl font-medium"
            style={{ color: 'var(--ink)' }}
          >
            What awaits inside SAINTLY
          </h2>
          <ul className="space-y-2.5">
            {SAINTLY_PILLARS.map((pillar) => (
              <li key={pillar.id} className="space-y-0.5">
                <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  {pillar.title}
                </p>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                  {pillar.description}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="pt-6 text-center text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
        Your favourites, nine-day novenas, and private prayer intentions stay synced cleanly across
        your devices.
      </p>
    </div>
  );
}
