import type { Metadata } from 'next';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getCachedSaintNovenaDetail,
  getCachedSaintNovenasIndex,
  getCachedSaintPrayersIndex,
  getCachedSaintsIndex,
  getCachedStandaloneNovenaDetail,
} from '@/lib/saints/catalog-cache';
import {
  daysUntilFeast,
  selectSaintOfTheDay,
  type CalendarDateParts,
  type RotatableSaint,
} from '@/lib/saints/rotation';
import { SLUG_PATTERN } from '@/lib/saints/schemas';
import type { Database, NovenaDayEntry } from '@/lib/supabase/database.types';

export interface SaintNovenaHeroSummary {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  feast_month: number;
  feast_day: number;
}

export interface SaintNovenaRecord {
  id: string;
  title: string;
  when_prayed: string | null;
  opening: string[];
  closing: string[];
  invocation: string;
  days: NovenaDayEntry[];
}

export interface SaintNovenaPageData {
  saint: SaintNovenaHeroSummary;
  novena: SaintNovenaRecord;
  completedDays: boolean[];
  intention: string | null;
  hasProgressRow: boolean;
  readerStep: number;
}

export type PublicStandaloneNovenaOgPreview =
  Database['public']['Functions']['get_standalone_novena_og_preview']['Returns'][number];

export interface StandaloneNovenaRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  when_prayed: string | null;
  opening: string[];
  closing: string[];
  invocation: string;
  days: NovenaDayEntry[];
}

export interface StandaloneNovenaPageData {
  novena: StandaloneNovenaRecord;
  completedDays: boolean[];
  intention: string | null;
  hasProgressRow: boolean;
  readerStep: number;
}

export interface FavouriteSaintSummary extends RotatableSaint {
  name: string;
  subtitle: string | null;
  rank: string | null;
  teaser: string | null;
  portrait_path: string | null;
  portrait_alt: string;
  portrait_pos_x: number;
  portrait_pos_y: number;
  portrait_has_thumb?: boolean;
  tint_primary: string;
  tint_secondary: string;
}

export interface FavouriteSaintItem {
  saint: FavouriteSaintSummary;
  daysUntil: number;
  hasPrayersOrNovena: boolean;
  createdAt: string;
}

export interface TodaySaintLinkSummary extends RotatableSaint {
  name: string;
}

export interface FavouritesPageData {
  items: FavouriteSaintItem[];
  todaySaint: TodaySaintLinkSummary | null;
}

interface JoinedFavouriteSaint extends FavouriteSaintSummary {
  status: 'draft' | 'published';
}

interface JoinedFavouriteRow {
  saint_id: string;
  created_at: string;
  saints: JoinedFavouriteSaint | JoinedFavouriteSaint[] | null;
}

function clampReaderStep(raw: number | null | undefined): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > 3) {
    return 1;
  }
  return raw;
}

function unwrapJoinedSaint(
  raw: JoinedFavouriteSaint | JoinedFavouriteSaint[] | null | undefined,
): JoinedFavouriteSaint | null {
  if (!raw) return null;
  return Array.isArray(raw) ? raw[0] ?? null : raw;
}

export async function loadSaintNovenaPageData(
  supabase: SupabaseClient<Database>,
  userId: string,
  slug: string,
  initialReaderStep?: number | null,
): Promise<SaintNovenaPageData | null> {
  const detail = await getCachedSaintNovenaDetail(supabase, slug);
  if (!detail) {
    return null;
  }

  const shouldQueryProfile = initialReaderStep === undefined;
  const [progressResult, profileResult] = await Promise.all([
    supabase
      .from('user_novena_progress')
      .select('completed_days, intention')
      .eq('user_id', userId)
      .eq('saint_id', detail.saint.id)
      .maybeSingle(),
    shouldQueryProfile
      ? supabase.from('profiles').select('reader_step').eq('id', userId).maybeSingle()
      : Promise.resolve(null),
  ]);

  if (progressResult.error) {
    console.error('loadSaintNovenaPageData progress query failed', progressResult.error.code);
  }
  if (profileResult?.error) {
    console.error('loadSaintNovenaPageData profile query failed', profileResult.error.code);
  }

  const progressRow = progressResult.data ?? null;
  const completedDays = Array.from({ length: 9 }, (_, index) =>
    Boolean(progressRow?.completed_days?.[index]),
  );

  return {
    saint: detail.saint,
    novena: detail.novena,
    completedDays,
    intention: progressRow?.intention ?? null,
    hasProgressRow: Boolean(progressRow),
    readerStep: clampReaderStep(
      shouldQueryProfile ? profileResult?.data?.reader_step : initialReaderStep,
    ),
  };
}

/**
 * Loads safe public Open Graph preview metadata for a published standalone novena
 * via the narrow `get_standalone_novena_og_preview` RPC. Returns `null` when missing or draft.
 */
export async function loadPublicStandaloneNovenaOgPreview(
  supabase: SupabaseClient<Database>,
  slug: string,
): Promise<PublicStandaloneNovenaOgPreview | null> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug || !SLUG_PATTERN.test(trimmedSlug)) {
    return null;
  }

  try {
    const { data, error } = await supabase.rpc('get_standalone_novena_og_preview', {
      p_slug: trimmedSlug,
    });

    if (error) {
      console.warn(
        'loadPublicStandaloneNovenaOgPreview failed',
        error.code || error.message || 'unknown',
      );
      return null;
    }

    const row = data?.[0];
    if (!row || !row.title?.trim()) {
      return null;
    }

    return row;
  } catch (err) {
    console.warn(
      'loadPublicStandaloneNovenaOgPreview failed',
      err instanceof Error ? err.message : 'unknown',
    );
    return null;
  }
}

/**
 * Builds Next.js Open Graph / Twitter metadata from a public standalone novena OG preview,
 * or emits non-leaking `noindex` metadata when missing or draft.
 */
export function buildStandaloneNovenaOgMetadata(
  preview: PublicStandaloneNovenaOgPreview | null,
  slug: string,
): Metadata {
  const title = preview?.title?.trim();
  if (!preview || !title) {
    return {
      title: 'SAINTLY',
      description: 'Sign in to read saint stories, daily prayers, and novenas on SAINTLY.',
      robots: { index: false },
    };
  }

  const subtitle = preview.subtitle?.trim() || null;
  const whenPrayed = preview.when_prayed?.trim() || null;
  const description = subtitle
    ? `${title} · ${subtitle} on SAINTLY.`
    : whenPrayed
      ? `${title} · ${whenPrayed} on SAINTLY.`
      : `Pray ${title} on SAINTLY.`;
  const ogTitle = `${title} · SAINTLY`;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
  const targetSlug = preview.slug || slug;
  const pageUrl = new URL(`/prayers/novenas/${targetSlug}`, baseUrl).toString();

  return {
    title,
    description,
    openGraph: {
      title: ogTitle,
      description,
      type: 'article',
      url: pageUrl,
    },
    twitter: {
      card: 'summary',
      title: ogTitle,
      description,
    },
  };
}

export async function loadStandaloneNovenaPageData(
  supabase: SupabaseClient<Database>,
  userId: string,
  slug: string,
  initialReaderStep?: number | null,
): Promise<StandaloneNovenaPageData | null> {
  const novena = await getCachedStandaloneNovenaDetail(supabase, slug);
  if (!novena) {
    return null;
  }

  const shouldQueryProfile = initialReaderStep === undefined;
  const [progressResult, profileResult] = await Promise.all([
    supabase
      .from('user_standalone_novena_progress')
      .select('completed_days, intention')
      .eq('user_id', userId)
      .eq('novena_id', novena.id)
      .maybeSingle(),
    shouldQueryProfile
      ? supabase.from('profiles').select('reader_step').eq('id', userId).maybeSingle()
      : Promise.resolve(null),
  ]);

  if (progressResult.error) {
    console.error('loadStandaloneNovenaPageData progress query failed', progressResult.error.code);
  }
  if (profileResult?.error) {
    console.error('loadStandaloneNovenaPageData profile query failed', profileResult.error.code);
  }

  const progressRow = progressResult.data ?? null;
  const completedDays = Array.from({ length: 9 }, (_, index) =>
    Boolean(progressRow?.completed_days?.[index]),
  );

  return {
    novena,
    completedDays,
    intention: progressRow?.intention ?? null,
    hasProgressRow: Boolean(progressRow),
    readerStep: clampReaderStep(
      shouldQueryProfile ? profileResult?.data?.reader_step : initialReaderStep,
    ),
  };
}

export async function loadFavouritesPageData(
  supabase: SupabaseClient<Database>,
  userId: string,
  activeDate: CalendarDateParts,
): Promise<FavouritesPageData> {
  const favouritesResult = await supabase
    .from('user_favourites')
    .select(
      'saint_id, created_at, saints!inner(id, slug, name, subtitle, feast_month, feast_day, rank, teaser, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, portrait_has_thumb, tint_primary, tint_secondary, status)',
    )
    .eq('user_id', userId)
    .eq('saints.status', 'published')
    .order('created_at', { ascending: false });

  if (favouritesResult.error) {
    console.error('loadFavouritesPageData favourites query failed', favouritesResult.error.code);
  }

  const joinedRows = ((favouritesResult.data ?? []) as unknown as JoinedFavouriteRow[])
    .map((row) => ({
      createdAt: row.created_at,
      saint: unwrapJoinedSaint(row.saints),
    }))
    .filter(
      (entry): entry is { createdAt: string; saint: JoinedFavouriteSaint } =>
        Boolean(entry.saint && entry.saint.status === 'published'),
    );

  if (joinedRows.length === 0) {
    const publishedSaints = await getCachedSaintsIndex(supabase);
    const todaySelection = selectSaintOfTheDay(publishedSaints, activeDate);
    const todaySaint = todaySelection?.saint ?? null;

    return {
      items: [],
      todaySaint,
    };
  }

  const [prayersIndex, novenasIndex] = await Promise.all([
    getCachedSaintPrayersIndex(supabase),
    getCachedSaintNovenasIndex(supabase),
  ]);

  const prayerOrNovenaIds = new Set<string>();
  for (const row of prayersIndex) {
    prayerOrNovenaIds.add(row.saint_id);
  }
  for (const row of novenasIndex) {
    prayerOrNovenaIds.add(row.saint_id);
  }

  const items: FavouriteSaintItem[] = joinedRows.map(({ createdAt, saint }) => ({
    saint: {
      id: saint.id,
      slug: saint.slug,
      name: saint.name,
      subtitle: saint.subtitle,
      feast_month: saint.feast_month,
      feast_day: saint.feast_day,
      rank: saint.rank,
      teaser: saint.teaser,
      portrait_path: saint.portrait_path,
      portrait_alt: saint.portrait_alt,
      portrait_pos_x: saint.portrait_pos_x,
      portrait_pos_y: saint.portrait_pos_y,
      portrait_has_thumb: saint.portrait_has_thumb === true,
      tint_primary: saint.tint_primary,
      tint_secondary: saint.tint_secondary,
    },
    daysUntil: daysUntilFeast({ month: saint.feast_month, day: saint.feast_day }, activeDate),
    hasPrayersOrNovena: prayerOrNovenaIds.has(saint.id),
    createdAt,
  }));

  return {
    items,
    todaySaint: null,
  };
}
