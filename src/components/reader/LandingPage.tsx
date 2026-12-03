import Link from 'next/link';
import { safeNextPath } from '@/lib/auth/safe-next-path';

export type SaintlyPillarId =
  | 'saint-of-the-day'
  | 'daily-prayers'
  | 'saints-library'
  | 'nine-day-novenas';

export interface SaintlyPillar {
  readonly id: SaintlyPillarId;
  readonly title: string;
  readonly description: string;
}

export const SAINTLY_PILLARS: readonly SaintlyPillar[] = [
  {
    id: 'saint-of-the-day',
    title: 'Saint of the Day',
    description:
      'Daily saint biography, feast countdown, and reflection tailored to your local date.',
  },
  {
    id: 'daily-prayers',
    title: 'Daily Prayers',
    description:
      'Morning prayers, midday devotions, evening prayers, and common Catholic prayers with adjustable reader text size.',
  },
  {
    id: 'saints-library',
    title: 'Saints Library',
    description:
      'Searchable collection of holy men and women organized by feast month and patronage.',
  },
  {
    id: 'nine-day-novenas',
    title: 'Nine-Day Novenas',
    description:
      'Guided nine-day prayers with private intentions and saved progress across devices.',
  },
] as const;

export interface LandingPageProps {
  nextPath?: string;
}

function PillarIcon({ id }: { id: SaintlyPillarId }) {
  switch (id) {
    case 'saint-of-the-day':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" />
        </svg>
      );
    case 'daily-prayers':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5Z" />
          <path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18" />
          <path d="M11.5 7.2v4.6M9.6 8.9h3.8" />
        </svg>
      );
    case 'saints-library':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h4.5v15H7a2.5 2.5 0 0 0-2.5 2.5V6.5Z" />
          <path d="M19.5 6.5A2.5 2.5 0 0 0 17 4h-5.5v15H17a2.5 2.5 0 0 1 2.5 2.5V6.5Z" />
        </svg>
      );
    case 'nine-day-novenas':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3c1.6 1.8 2.2 3 2.2 4.1a2.2 2.2 0 0 1-4.4 0C9.8 6 10.4 4.8 12 3Z" />
          <path d="M9 12h6v9H9z" />
          <path d="M12 9.5V12" />
        </svg>
      );
  }
}

export function LandingPage({ nextPath = '/' }: LandingPageProps) {
  const safeNext = safeNextPath(nextPath);
  const registerHref =
    safeNext === '/' ? '/register' : `/register?next=${encodeURIComponent(safeNext)}`;
  const loginHref = safeNext === '/' ? '/login' : `/login?next=${encodeURIComponent(safeNext)}`;

  return (
    <div className="min-h-[100dvh]" style={{ background: 'var(--bg)', color: 'var(--ink)' }}>
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[960px] flex-col justify-between px-5 py-8 sm:px-8 sm:py-12">
        <div className="space-y-10 sm:space-y-12">
          <header
            className="flex items-center gap-3 border-b pb-5"
            style={{ borderColor: 'var(--line)' }}
          >
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold"
              style={{ background: 'var(--royal)', color: 'var(--gold)' }}
              aria-hidden="true"
            >
              ✝
            </span>
            <div>
              <span
                className="font-serif-display block text-2xl font-semibold leading-none tracking-tight"
                style={{ color: 'var(--ink)' }}
              >
                SAINTLY
              </span>
              <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                Catholic Daily Devotional
              </p>
            </div>
          </header>

          <main className="space-y-10 sm:space-y-12">
            <section className="max-w-2xl space-y-5">
              <p className="eyebrow">Catholic Daily Devotional</p>
              <h1
                className="font-serif-display text-4xl font-medium leading-tight sm:text-5xl"
                style={{ color: 'var(--ink)' }}
              >
                Walk with the saints in daily prayer
              </h1>
              <p
                className="text-base leading-relaxed sm:text-lg"
                style={{ color: 'var(--ink-soft)' }}
              >
                Begin each morning with the witness of a saint, pray classic Catholic devotions in
                a calm distraction-free reader, and keep your nine-day novenas close at hand.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                <Link
                  href={registerHref}
                  className="inline-flex min-h-[48px] min-w-[44px] items-center justify-center rounded-xl px-6 text-base font-semibold transition active:scale-[0.99]"
                  style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
                >
                  Create Account
                </Link>
                <Link
                  href={loginHref}
                  className="inline-flex min-h-[48px] min-w-[44px] items-center justify-center rounded-xl border px-6 text-base font-semibold transition active:scale-[0.99]"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--action-outline)',
                    color: 'var(--action-outline)',
                  }}
                >
                  Sign In
                </Link>
              </div>
            </section>

            <section aria-labelledby="pillars-heading" className="space-y-4">
              <div className="space-y-1">
                <p className="eyebrow">Inside SAINTLY</p>
                <h2
                  id="pillars-heading"
                  className="font-serif-display text-2xl font-medium sm:text-3xl"
                  style={{ color: 'var(--ink)' }}
                >
                  Four quiet companions for daily devotion
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {SAINTLY_PILLARS.map((pillar) => (
                  <article key={pillar.id} className="card-surface p-5 sm:p-6">
                    <div className="flex items-start gap-4">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                        style={{ background: 'var(--royal)', color: 'var(--gold)' }}
                        aria-hidden="true"
                      >
                        <PillarIcon id={pillar.id} />
                      </span>
                      <div className="space-y-1.5">
                        <h3
                          className="font-serif-display text-xl font-semibold leading-snug"
                          style={{ color: 'var(--ink)' }}
                        >
                          {pillar.title}
                        </h3>
                        <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                          {pillar.description}
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </main>
        </div>

        <footer className="pt-10">
          <p
            className="border-t pt-6 text-center text-xs leading-relaxed"
            style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            Your personal favourites, nine-day novenas, private prayer intentions, and offline
            reading stay synced privately across your devices.
          </p>
        </footer>
      </div>
    </div>
  );
}
