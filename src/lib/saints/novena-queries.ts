import type { SupabaseClient } from '@supabase/supabase-js';
import {
  daysUntilFeast,
  selectSaintOfTheDay,
  type CalendarDateParts,
  type RotatableSaint,
} from '@/lib/saints/rotation';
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

export interface FavouriteSaintSummary extends RotatableSaint {
  name: string;
  subtitle: string | null;
  rank: string | null;
  teaser: string | null;
  background: string;
  portrait_path: string | null;
  portrait_alt: string;
  portrait_pos_x: number;
  portrait_pos_y: number;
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

function normalizeNovenaDays(rawDays: readonly NovenaDayEntry[] | null | undefined): NovenaDayEntry[] {
  return Array.from({ length: 9 }, (_, index) => {
    const entry = rawDays?.[index];
    const theme = typeof entry?.theme === 'string' && entry.theme.trim() ? entry.theme.trim() : `Day ${index + 1}`;
    const text = typeof entry?.text === 'string' ? entry.text : '';
    return { theme, text };
  });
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
): Promise<SaintNovenaPageData | null> {
  const { data: saint, error: saintError } = await supabase
    .from('saints')
    .select('id, slug, name, subtitle, feast_month, feast_day')
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();

  if (saintError) {
    console.error('loadSaintNovenaPageData saint query failed', saintError.code);
    return null;
  }

  if (!saint) {
    return null;
  }

  const [novenaResult, progressResult, profileResult] = await Promise.all([
    supabase
      .from('saint_novenas')
      .select('id, title, when_prayed, opening, closing, invocation, days')
      .eq('saint_id', saint.id)
      .maybeSingle(),
    supabase
      .from('user_novena_progress')
      .select('completed_days, intention')
      .eq('user_id', userId)
      .eq('saint_id', saint.id)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('reader_step')
      .eq('id', userId)
      .maybeSingle(),
  ]);

  if (novenaResult.error) {
    console.error('loadSaintNovenaPageData novena query failed', novenaResult.error.code);
    return null;
  }
  if (!novenaResult.data) {
    return null;
  }
  if (progressResult.error) {
    console.error('loadSaintNovenaPageData progress query failed', progressResult.error.code);
  }
  if (profileResult.error) {
    console.error('loadSaintNovenaPageData profile query failed', profileResult.error.code);
  }

  const novena = novenaResult.data;
  const progressRow = progressResult.data ?? null;
  const completedDays = Array.from({ length: 9 }, (_, index) =>
    Boolean(progressRow?.completed_days?.[index]),
  );

  return {
    saint,
    novena: {
      id: novena.id,
      title: novena.title,
      when_prayed: novena.when_prayed,
      opening: Array.isArray(novena.opening) ? novena.opening : [],
      closing: Array.isArray(novena.closing) ? novena.closing : [],
      invocation: novena.invocation,
      days: normalizeNovenaDays(novena.days),
    },
    completedDays,
    intention: progressRow?.intention ?? null,
    hasProgressRow: Boolean(progressRow),
    readerStep: clampReaderStep(profileResult.data?.reader_step),
  };
}

export async function loadFavouritesPageData(
  supabase: SupabaseClient<Database>,
  userId: string,
  activeDate: CalendarDateParts,
): Promise<FavouritesPageData> {
  const [favouritesResult, publishedSaintsResult] = await Promise.all([
    supabase
      .from('user_favourites')
      .select(
        'saint_id, created_at, saints!inner(id, slug, name, subtitle, feast_month, feast_day, rank, teaser, background, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary, status)',
      )
      .eq('user_id', userId)
      .eq('saints.status', 'published')
      .order('created_at', { ascending: false }),
    supabase
      .from('saints')
      .select('id, slug, name, feast_month, feast_day')
      .eq('status', 'published')
      .order('feast_month', { ascending: true })
      .order('feast_day', { ascending: true })
      .order('slug', { ascending: true }),
  ]);

  if (favouritesResult.error) {
    console.error('loadFavouritesPageData favourites query failed', favouritesResult.error.code);
  }
  if (publishedSaintsResult.error) {
    console.error('loadFavouritesPageData saints query failed', publishedSaintsResult.error.code);
  }

  const publishedSaints = (publishedSaintsResult.data ?? []) as TodaySaintLinkSummary[];
  const todaySelection = selectSaintOfTheDay(publishedSaints, activeDate);
  const todaySaint = todaySelection?.saint ?? null;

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
    return {
      items: [],
      todaySaint,
    };
  }

  const savedIds = joinedRows.map((entry) => entry.saint.id);
  const [prayersResult, novenasResult] = await Promise.all([
    supabase.from('saint_prayers').select('saint_id').in('saint_id', savedIds),
    supabase.from('saint_novenas').select('saint_id').in('saint_id', savedIds),
  ]);

  if (prayersResult.error) {
    console.error('loadFavouritesPageData saint_prayers query failed', prayersResult.error.code);
  }
  if (novenasResult.error) {
    console.error('loadFavouritesPageData saint_novenas query failed', novenasResult.error.code);
  }

  const prayerOrNovenaIds = new Set<string>();
  for (const row of prayersResult.data ?? []) {
    prayerOrNovenaIds.add(row.saint_id);
  }
  for (const row of novenasResult.data ?? []) {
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
      background: saint.background,
      portrait_path: saint.portrait_path,
      portrait_alt: saint.portrait_alt,
      portrait_pos_x: saint.portrait_pos_x,
      portrait_pos_y: saint.portrait_pos_y,
      tint_primary: saint.tint_primary,
      tint_secondary: saint.tint_secondary,
    },
    daysUntil: daysUntilFeast({ month: saint.feast_month, day: saint.feast_day }, activeDate),
    hasPrayersOrNovena: prayerOrNovenaIds.has(saint.id),
    createdAt,
  }));

  return {
    items,
    todaySaint,
  };
}
