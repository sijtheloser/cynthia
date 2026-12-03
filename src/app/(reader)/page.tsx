import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import { LandingPage } from '@/components/reader/LandingPage';
import { getCurrentUser } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { formatFeastLabel, getSaintTeaser, stripSaintHonorific } from '@/lib/saints/format';
import {
  formatCountdownLabel,
  loadTodayScreenData,
  type DailyPrayerCategory,
} from '@/lib/saints/queries';
import { parseStrictDateParam, resolveLocalCalendarParts } from '@/lib/saints/rotation';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const description =
    'Discover a different saint every day, pray morning and evening devotions, explore the Saints Library, and track nine-day novenas.';

  return {
    title: 'SAINTLY',
    description,
    openGraph: {
      title: 'SAINTLY',
      description,
      type: 'website',
    },
  };
}

function getDailyShortcutLabel(category: DailyPrayerCategory): string {
  switch (category) {
    case 'morning':
      return 'Morning Prayer';
    case 'devotion':
      return 'Midday Devotion';
    case 'evening':
      return 'Evening Prayer';
    case 'common':
      return 'Daily Prayer';
  }
}

function decodeTimezoneCookie(rawCookie: string | undefined): string | null {
  if (!rawCookie) return null;
  try {
    return decodeURIComponent(rawCookie);
  } catch {
    return rawCookie;
  }
}

interface TodayPageProps {
  searchParams: Promise<{ date?: string | string[] }>;
}

export default async function TodayPage({ searchParams }: TodayPageProps) {
  const [{ supabase, user }, resolvedParams] = await Promise.all([getCurrentUser(), searchParams]);
  const rawDate = typeof resolvedParams.date === 'string' ? resolvedParams.date : undefined;
  const parsedPreviewDate = parseStrictDateParam(rawDate);

  if (!user) {
    const nextPath = safeNextPath(parsedPreviewDate && rawDate ? `/?date=${rawDate.trim()}` : '/');
    return <LandingPage nextPath={nextPath} />;
  }

  const cookieStore = await cookies();
  const decodedTz = decodeTimezoneCookie(cookieStore.get('saintly_tz')?.value);
  const localNow = resolveLocalCalendarParts(decodedTz);
  const activeDate = parsedPreviewDate ?? {
    year: localNow.year,
    month: localNow.month,
    day: localNow.day,
  };

  const data = await loadTodayScreenData(supabase, user.id, activeDate, localNow.hour);
  const { hero, isFeast, coFeastSaints, dailyPrayerShortcut, activeNovenas, upcomingFeasts } = data;
  const favouriteSet = new Set(data.favouriteSaintIds);
  const heroShortName = hero ? stripSaintHonorific(hero.name) : '';

  return (
    <main className="px-5 pt-5 pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))] space-y-6">
      {/* 1. Brand header + Greeting */}
      <div className="space-y-4">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold"
              style={{ background: 'var(--royal)', color: 'var(--gold)' }}
              aria-hidden="true"
            >
              ✝
            </span>
            <div>
              <span
                className="font-serif-display block text-xl font-semibold leading-none tracking-tight"
                style={{ color: 'var(--ink)' }}
              >
                SAINTLY
              </span>
              <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                <span className="font-semibold" style={{ color: 'var(--ink-soft)' }}>
                  {data.headerDate.weekday}
                </span>{' '}
                · {data.headerDate.dateLabel}
              </p>
            </div>
          </div>

          <Link
            href="/account"
            aria-label="Account and settings"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border transition active:scale-[0.97]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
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
              <circle cx="12" cy="8.5" r="3.5" />
              <path d="M5.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
            </svg>
          </Link>
        </header>

        <section className="space-y-1">
          <p className="eyebrow">{data.greeting}</p>
          <h1
            className="font-serif-display text-[28px] font-medium leading-tight sm:text-3xl"
            style={{ color: 'var(--ink)' }}
          >
            {hero && isFeast ? `Today the Church celebrates ${hero.name}.` : 'Walk with a saint today.'}
          </h1>
        </section>
      </div>

      {/* 2. Time-aware Daily Prayer shortcut */}
      {dailyPrayerShortcut ? (
        <section aria-label="Daily prayer shortcut">
          <Link
            href={`/prayers/${dailyPrayerShortcut.slug}`}
            className="card-surface flex min-h-[60px] items-center justify-between gap-3 px-4 py-3.5 transition active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
                style={{ background: 'var(--surface-2)', color: 'var(--action-outline)' }}
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5Z" />
                  <path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18" />
                  <path d="M11.5 7.2v4.6M9.6 8.9h3.8" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="eyebrow">{getDailyShortcutLabel(dailyPrayerShortcut.category)}</p>
                <p className="font-serif-display truncate text-lg font-medium" style={{ color: 'var(--ink)' }}>
                  {dailyPrayerShortcut.title}
                </p>
                <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                  {dailyPrayerShortcut.note || dailyPrayerShortcut.kind}
                </p>
              </div>
            </div>

            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ color: 'var(--muted)' }}
              aria-hidden="true"
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </section>
      ) : null}

      {/* 3. Active Novenas strip */}
      {activeNovenas.length > 0 ? (
        <section className="space-y-3" aria-label="Active novenas">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
              Active Novenas
            </h2>
            <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              {activeNovenas.length} {activeNovenas.length === 1 ? 'novena' : 'novenas'}
            </span>
          </div>

          <ul className="space-y-3">
            {activeNovenas.map((novena) => (
              <li key={novena.saintId} className="card-surface p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="eyebrow">Day {novena.nextDay} of 9</p>
                    <h3 className="font-serif-display text-lg font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
                      {novena.novenaTitle}
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--muted)' }}>
                      {novena.saintName}
                    </p>
                  </div>

                  <Link
                    href={`/saints/${novena.saintSlug}/novena`}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full px-4 text-xs font-semibold transition active:scale-[0.98]"
                    style={{
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }}
                  >
                    Pray Day {novena.nextDay}
                  </Link>
                </div>

                <div
                  className="grid grid-cols-9 gap-1.5"
                  role="img"
                  aria-label={`${novena.completedCount} of 9 days prayed`}
                >
                  {novena.completedDays.map((completed, index) => (
                    <span
                      key={index}
                      className="h-2 rounded-full"
                      style={{
                        background: completed ? 'var(--gold-ui)' : 'var(--surface-2)',
                      }}
                    />
                  ))}
                </div>

                {novena.intention ? (
                  <p
                    className="line-clamp-2 rounded-xl px-3 py-2 text-xs italic leading-relaxed"
                    style={{
                      background: 'var(--surface-2)',
                      color: 'var(--ink-soft)',
                    }}
                  >
                    &ldquo;{novena.intention}&rdquo;
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 4. Saint of the Day hero card (or calm empty state) */}
      {hero ? (
        <section aria-label="Saint of the Day">
          <Link
            href={`/saints/${hero.slug}`}
            aria-label={`Saint of the Day: ${hero.name}. Tap to read their story.`}
            className="block rounded-[var(--radius)] shadow-[var(--shadow)] transition active:scale-[0.99]"
          >
            <SaintPortrait
              name={hero.name}
              portraitPath={hero.portrait_path}
              portraitAlt={hero.portrait_alt}
              portraitPosX={hero.portrait_pos_x}
              portraitPosY={hero.portrait_pos_y}
              tintPrimary={hero.tint_primary}
              tintSecondary={hero.tint_secondary}
              priority
              className="aspect-[4/5] w-full rounded-[var(--radius)]"
              monogramClassName="text-8xl"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(8, 24, 48, 0.25) 0%, rgba(8, 24, 48, 0.08) 42%, rgba(8, 24, 48, 0.88) 100%)',
                }}
              />

              <div className="absolute inset-x-0 top-0 p-4">
                <span
                  className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wide"
                  style={{
                    background: 'rgba(8, 24, 48, 0.72)',
                    color: '#f4f6fa',
                    border: '1px solid rgba(214, 166, 68, 0.45)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ background: 'var(--gold)' }}
                  />
                  {isFeast ? 'Feast day today' : 'Saint of the Day'}
                </span>
              </div>

              <div className="absolute inset-x-0 bottom-0 space-y-2 p-5">
                <p className="text-xs font-semibold tracking-wide" style={{ color: '#e5bc62' }}>
                  {hero.rank ? `${hero.rank} · ` : ''}
                  {formatFeastLabel(hero.feast_month, hero.feast_day)}
                </p>
                <h2
                  className="font-serif-display text-3xl font-semibold leading-tight"
                  style={{ color: '#ffffff' }}
                >
                  {hero.name}
                </h2>
                <p className="line-clamp-3 text-sm leading-relaxed" style={{ color: '#e8eef7' }}>
                  {getSaintTeaser(hero.teaser, hero.background)}
                </p>
                <span
                  className="inline-flex items-center gap-1.5 pt-1 text-sm font-semibold"
                  style={{ color: '#ffffff' }}
                >
                  Read their story
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </span>
              </div>
            </SaintPortrait>
          </Link>
        </section>
      ) : (
        <section className="card-surface p-6 space-y-2 text-center" aria-label="Saint of the Day">
          <p className="eyebrow">Saint of the Day</p>
          <h2 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
            The library is being prepared
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            Published saints will appear here once they are ready.
          </p>
        </section>
      )}

      {/* 5. Co-feast banner */}
      {coFeastSaints.length > 0 ? (
        <section
          className="card-surface p-4 space-y-2.5"
          aria-label="Also celebrated today"
          style={{ background: 'var(--gold-soft)', borderColor: 'var(--line)' }}
        >
          <p className="eyebrow">Also celebrated today</p>
          <div className="flex flex-wrap gap-2">
            {coFeastSaints.map((coSaint) => (
              <Link
                key={coSaint.id}
                href={`/saints/${coSaint.slug}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-medium transition active:scale-[0.98]"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <span>{coSaint.name}</span>
                <span aria-hidden="true" style={{ color: 'var(--gold-ink)' }}>
                  →
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* 6. A word for today quote card */}
      {hero?.message_quote ? (
        <figure className="card-surface p-5 space-y-2.5">
          <p className="eyebrow">A word for today</p>
          <blockquote
            className="font-serif-display text-xl italic leading-relaxed"
            style={{ color: 'var(--ink)' }}
          >
            &ldquo;{hero.message_quote}&rdquo;
          </blockquote>
          {hero.message_source ? (
            <figcaption className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              {hero.message_source}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      {/* 7. Quick actions */}
      {hero && (data.heroPrayerCount > 0 || data.heroHasNovena) ? (
        <section
          className={`grid gap-3 ${data.heroPrayerCount > 0 && data.heroHasNovena ? 'grid-cols-2' : 'grid-cols-1'}`}
          aria-label="Quick actions"
        >
          {data.heroPrayerCount > 0 ? (
            <Link
              href={`/saints/${hero.slug}/prayers`}
              className="card-surface flex min-h-[76px] flex-col justify-between p-4 transition active:scale-[0.98]"
            >
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl"
                style={{ background: 'var(--surface-2)', color: 'var(--action-outline)' }}
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5Z" />
                  <path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18" />
                  <path d="M11.5 7.2v4.6M9.6 8.9h3.8" />
                </svg>
              </span>
              <div className="pt-2">
                <p className="text-sm font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
                  Pray with {heroShortName}
                </p>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  {data.heroPrayerCount} {data.heroPrayerCount === 1 ? 'prayer' : 'prayers'}
                </p>
              </div>
            </Link>
          ) : null}

          {data.heroHasNovena ? (
            <Link
              href={`/saints/${hero.slug}/novena`}
              className="card-surface flex min-h-[76px] flex-col justify-between p-4 transition active:scale-[0.98]"
            >
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl"
                style={{ background: 'var(--gold-soft)', color: 'var(--gold-ui)' }}
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3c1.6 1.8 2.2 3 2.2 4.1a2.2 2.2 0 0 1-4.4 0C9.8 6 10.4 4.8 12 3Z" />
                  <path d="M9 12h6v9H9z" />
                  <path d="M12 9.5V12" />
                </svg>
              </span>
              <div className="pt-2">
                <p className="text-sm font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
                  Novena
                </p>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Nine days of prayer
                </p>
              </div>
            </Link>
          ) : null}
        </section>
      ) : null}

      {/* 8. Upcoming feast days */}
      {upcomingFeasts.length > 0 ? (
        <section className="space-y-3" aria-label="Upcoming feast days">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
              Upcoming feast days
            </h2>
            <Link
              href="/saints"
              className="inline-flex min-h-[44px] items-center px-1 text-sm font-semibold"
              style={{ color: 'var(--action-outline)' }}
            >
              View all
            </Link>
          </div>

          <ul className="space-y-2.5">
            {upcomingFeasts.map(({ saint, daysUntil }) => {
              const isSaved = favouriteSet.has(saint.id);

              return (
                <li key={saint.id}>
                  <Link
                    href={`/saints/${saint.slug}`}
                    className="card-surface flex min-h-[68px] items-center gap-3.5 p-3 transition active:scale-[0.99]"
                  >
                    <SaintPortrait
                      name={saint.name}
                      portraitPath={saint.portrait_path}
                      portraitAlt=""
                      portraitPosX={saint.portrait_pos_x}
                      portraitPosY={saint.portrait_pos_y}
                      tintPrimary={saint.tint_primary}
                      tintSecondary={saint.tint_secondary}
                      className="h-14 w-14 shrink-0 rounded-2xl"
                      monogramClassName="text-2xl"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-serif-display truncate text-lg font-medium" style={{ color: 'var(--ink)' }}>
                          {saint.name}
                        </h3>
                        {isSaved ? (
                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4 shrink-0"
                            fill="currentColor"
                            role="img"
                            aria-label="In your favourites"
                            style={{ color: 'var(--gold-ui)' }}
                          >
                            <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
                          </svg>
                        ) : null}
                      </div>
                      <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                        {formatFeastLabel(saint.feast_month, saint.feast_day)} · {formatCountdownLabel(daysUntil)}
                      </p>
                    </div>

                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ color: 'var(--muted)' }}
                      aria-hidden="true"
                    >
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
