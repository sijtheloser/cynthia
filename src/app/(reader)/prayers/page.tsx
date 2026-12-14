import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { PrayersHubClient, type PrayersHubTab } from '@/components/reader/PrayersHubClient';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser, getCurrentUserProfile } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { loadPrayersHubData } from '@/lib/saints/prayer-queries';
import { toReaderProfileIdentity } from '@/lib/saints/queries';
import { resolveLocalCalendarParts } from '@/lib/saints/rotation';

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

function parseInitialTab(rawTab: string | string[] | undefined): PrayersHubTab | null {
  if (rawTab === 'daily' || rawTab === 'novenas' || rawTab === 'saints') {
    return rawTab;
  }
  return null;
}

interface PrayersPageProps {
  searchParams: Promise<{ tab?: string | string[] }>;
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

  const [data, profile] = await Promise.all([
    loadPrayersHubData(supabase, user.id, activeDate),
    getCurrentUserProfile(),
  ]);
  const profileIdentity = toReaderProfileIdentity(profile);

  return (
    <PrayersHubClient
      data={data}
      initialTab={parsedTab ?? 'daily'}
      profileIdentity={profileIdentity}
    />
  );
}
