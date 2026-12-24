import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import {
  PrayersHubClient,
  type PrayersHubInitialFilters,
  type PrayersHubTab,
} from '@/components/reader/PrayersHubClient';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser, getCurrentUserProfile } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import type { SaintPrayerFilterKind } from '@/lib/saints/catalog-helpers';
import { loadPrayersHubData } from '@/lib/saints/prayer-queries';
import { toReaderProfileIdentity, type DailyPrayerCategory } from '@/lib/saints/queries';
import { getDailyPrayerBucket, resolveLocalCalendarParts } from '@/lib/saints/rotation';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Prayers · SAINTLY',
    description:
      'Pray daily Catholic prayers, track nine-day novenas, and explore saint prayers on SAINTLY.',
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

function firstParam(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

function parseInitialTab(rawTab: string | string[] | undefined): PrayersHubTab | null {
  const val = firstParam(rawTab);
  if (val === 'daily' || val === 'novenas' || val === 'saints') {
    return val;
  }
  return null;
}

function parseInitialCategory(
  rawCat: string | string[] | undefined,
): DailyPrayerCategory | null {
  const val = firstParam(rawCat);
  if (val === 'morning' || val === 'evening' || val === 'devotion' || val === 'common') {
    return val;
  }
  return null;
}

function parseInitialPrayerKind(rawKind: string | string[] | undefined): SaintPrayerFilterKind {
  const val = firstParam(rawKind);
  if (val === 'written' || val === 'missal' || val === 'intercession') {
    return val;
  }
  return 'all';
}

interface PrayersPageProps {
  searchParams: Promise<{
    tab?: string | string[];
    cat?: string | string[];
    kind?: string | string[];
    q?: string | string[];
  }>;
}

export default async function PrayersPage({ searchParams }: PrayersPageProps) {
  const [{ supabase, user }, resolvedParams] = await Promise.all([getCurrentUser(), searchParams]);
  const parsedTab = parseInitialTab(resolvedParams.tab);

  if (!user) {
    const nextPath = safeNextPath(parsedTab ? `/prayers?tab=${parsedTab}` : '/prayers');
    return (
      <SignInGate
        nextPath={nextPath}
        eyebrow="Daily Devotions"
        title="Sign in to pray with the Church"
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
  const activeTimeBucket = getDailyPrayerBucket(localNow.hour);

  const [data, profile] = await Promise.all([
    loadPrayersHubData(supabase, user.id, activeDate),
    getCurrentUserProfile(),
  ]);
  const profileIdentity = toReaderProfileIdentity(profile);

  const rawQuery = firstParam(resolvedParams.q) ?? '';
  const initialFilters: PrayersHubInitialFilters = {
    category: parseInitialCategory(resolvedParams.cat),
    prayerKind: parseInitialPrayerKind(resolvedParams.kind),
    query: rawQuery.slice(0, 100),
  };

  return (
    <PrayersHubClient
      data={data}
      initialTab={parsedTab ?? 'daily'}
      activeTimeBucket={activeTimeBucket}
      initialFilters={initialFilters}
      profileIdentity={profileIdentity}
    />
  );
}
