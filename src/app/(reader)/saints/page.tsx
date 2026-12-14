import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { SaintsLibraryClient } from '@/components/reader/SaintsLibraryClient';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser, getCurrentUserProfile } from '@/lib/auth/guards';
import { loadSaintsLibraryData, toReaderProfileIdentity } from '@/lib/saints/queries';
import { resolveLocalCalendarParts } from '@/lib/saints/rotation';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Saints Library · SAINTLY',
    description: 'Search and filter Catholic saints by name, feast day, month, or patronage on SAINTLY.',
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

export default async function SaintsLibraryPage() {
  const { supabase, user } = await getCurrentUser();

  if (!user) {
    return (
      <SignInGate
        nextPath="/saints"
        eyebrow="Saints Library"
        title="Sign in to explore the Saints Library"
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
    loadSaintsLibraryData(supabase, user.id),
    getCurrentUserProfile(),
  ]);
  const profileIdentity = toReaderProfileIdentity(profile);

  return (
    <SaintsLibraryClient
      saints={data.saints}
      favouriteSaintIds={data.favouriteSaintIds}
      activeDate={activeDate}
      profileIdentity={profileIdentity}
    />
  );
}
