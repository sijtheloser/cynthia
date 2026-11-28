import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { FavouriteSaintCard } from '@/components/reader/FavouriteButton';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser } from '@/lib/auth/guards';
import { loadFavouritesPageData } from '@/lib/saints/novena-queries';
import { resolveLocalCalendarParts } from '@/lib/saints/rotation';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Favourites · SAINTLY',
    description: 'Your saved Catholic saints, feast countdowns, and quick links to stories and prayers on SAINTLY.',
  };
}

function decodeTimezoneCookie(rawCookie: string | undefined): string | null {
  if (!rawCookie) return null;
  try {
    return decodeURIComponent(rawCookie);
  } catch {
    return rawCookie;
  }
}

export default async function FavouritesPage() {
  const { supabase, user } = await getCurrentUser();

  if (!user) {
    return (
      <SignInGate
        nextPath="/favourites"
        eyebrow="Your Saints"
        title="Sign in to view your Favourites"
      />
    );
  }

  const cookieStore = await cookies();
  const decodedTz = decodeTimezoneCookie(cookieStore.get('saintly_tz')?.value);
  const localNow = resolveLocalCalendarParts(decodedTz);
  const activeDate = {
    year: localNow.year,
    month: localNow.month,
    day: localNow.day,
  };

  const { items, todaySaint } = await loadFavouritesPageData(supabase, user.id, activeDate);

  return (
    <main className="px-5 pt-5 pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))] space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="eyebrow">Your Saints</p>
          <h1
            className="font-serif-display text-[28px] font-medium leading-tight sm:text-3xl"
            style={{ color: 'var(--ink)' }}
          >
            Favourites
          </h1>
          {items.length > 0 ? (
            <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              {items.length} saved {items.length === 1 ? 'saint' : 'saints'}. Tap one to read or pray.
            </p>
          ) : null}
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

      {items.length > 0 ? (
        <section aria-label="Saved saints">
          <ul className="space-y-3">
            {items.map((item) => (
              <FavouriteSaintCard key={item.saint.id} item={item} />
            ))}
          </ul>
        </section>
      ) : (
        <section className="card-surface p-6 text-center space-y-3.5" aria-label="No favourites yet">
          <div
            className="mx-auto grid h-12 w-12 place-items-center rounded-full"
            style={{ background: 'var(--gold-soft)', color: 'var(--gold-ui)' }}
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
            </svg>
          </div>

          <div className="space-y-1">
            <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
              No favourites yet
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
              When a saint speaks to you, tap the heart to keep them here.
            </p>
          </div>

          <Link
            href={todaySaint ? `/saints/${todaySaint.slug}` : '/saints'}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--action)',
              color: 'var(--action-ink)',
            }}
          >
            {todaySaint ? 'Meet today’s saint' : 'Browse Saints Library'}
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
          </Link>
        </section>
      )}
    </main>
  );
}
