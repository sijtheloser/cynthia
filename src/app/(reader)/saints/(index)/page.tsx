import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import {
  SaintsLibraryClient,
  type SaintsLibraryInitialFilters,
} from '@/components/reader/SaintsLibraryClient';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser, getCurrentUserProfile } from '@/lib/auth/guards';
import type { SaintsBrowseMode } from '@/lib/saints/catalog-helpers';
import { loadSaintsLibraryData, toReaderProfileIdentity } from '@/lib/saints/queries';
import { resolveLocalCalendarParts } from '@/lib/saints/rotation';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Saints Library · SAINTLY',
    description: 'Search and filter Catholic saints by name, feast day, month, or patronage on SAINTLY.',
  };
}

interface SaintsSearchParams {
  view?: string;
  month?: string;
  patronage?: string;
  letter?: string;
  q?: string;
}

export interface SaintsLibraryPageProps {
  searchParams?: Promise<SaintsSearchParams>;
}

function decodeTimezoneCookie(rawCookie: string | undefined): string | null {
  if (!rawCookie) return null;
  try {
    return decodeURIComponent(rawCookie);
  } catch {
    return rawCookie;
  }
}

function parseInitialFilters(rawParams: SaintsSearchParams | undefined): SaintsLibraryInitialFilters {
  const rawView = rawParams?.view?.trim().toLowerCase();
  const view: SaintsBrowseMode =
    rawView === 'upcoming' || rawView === 'az' ? rawView : 'month';

  const rawMonth = rawParams?.month?.trim();
  const parsedMonth = rawMonth ? Number(rawMonth) : NaN;
  const month =
    Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12 ? parsedMonth : null;

  const trimmedPatronage = rawParams?.patronage?.trim() ?? '';
  const patronage = trimmedPatronage ? trimmedPatronage.slice(0, 80) : null;

  const rawLetter = rawParams?.letter?.trim().toUpperCase() ?? '';
  const letter = /^[A-Z#]$/.test(rawLetter) ? rawLetter : null;

  const query = rawParams?.q ? rawParams.q.slice(0, 100) : '';

  return {
    view,
    month,
    patronage,
    letter,
    query,
  };
}

export default async function SaintsLibraryPage({ searchParams }: SaintsLibraryPageProps) {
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

  const [cookieStore, resolvedSearchParams, data, profile] = await Promise.all([
    cookies(),
    searchParams ? searchParams : Promise.resolve(undefined),
    loadSaintsLibraryData(supabase, user.id),
    getCurrentUserProfile(),
  ]);

  const decodedTz = decodeTimezoneCookie(cookieStore.get('saintly_tz')?.value);
  const localNow = resolveLocalCalendarParts(decodedTz);
  const activeDate = {
    year: localNow.year,
    month: localNow.month,
    day: localNow.day,
  };

  const profileIdentity = toReaderProfileIdentity(profile);
  const initialFilters = parseInitialFilters(resolvedSearchParams);

  return (
    <SaintsLibraryClient
      saints={data.saints}
      favouriteSaintIds={data.favouriteSaintIds}
      activeDate={activeDate}
      profileIdentity={profileIdentity}
      initialFilters={initialFilters}
    />
  );
}
