import type { SupabaseClient } from '@supabase/supabase-js';
import {
  daysUntilFeast,
  getDailyPrayerBucket,
  selectSaintOfTheDay,
  type CalendarDateParts,
  type DailyPrayerBucket,
  type RotatableSaint,
} from '@/lib/saints/rotation';
import type { Database } from '@/lib/supabase/database.types';

export type DailyPrayerCategory = Database['public']['Tables']['daily_prayers']['Row']['category'];

export interface DailyPrayerShortcutItem {
  id: string;
  slug: string;
  title: string;
  category: DailyPrayerCategory;
  kind: string;
  note: string | null;
  sort_order: number;
  status?: 'draft' | 'published';
}

export interface ActiveNovenaInputRow {
  saint_id: string;
  completed_days: boolean[] | null;
  intention: string | null;
  updated_at?: string;
  saintName: string;
  saintSlug: string;
  novenaTitle: string;
}

export interface ActiveNovenaItem {
  saintId: string;
  saintSlug: string;
  saintName: string;
  novenaTitle: string;
  completedDays: boolean[];
  completedCount: number;
  nextDay: number;
  intention: string | null;
}

export interface TodaySaintSummary extends RotatableSaint {
  name: string;
  subtitle: string | null;
  rank: string | null;
  teaser: string | null;
  background: string;
  message_quote: string | null;
  message_source: string | null;
  portrait_path: string | null;
  portrait_alt: string;
  portrait_pos_x: number;
  portrait_pos_y: number;
  tint_primary: string;
  tint_secondary: string;
}

export interface UpcomingFeastItem<T extends RotatableSaint = TodaySaintSummary> {
  saint: T;
  daysUntil: number;
}

export interface LocalHeaderDate {
  weekday: string;
  dateLabel: string;
}

export interface TodayScreenData {
  publishedSaintCount: number;
  hero: TodaySaintSummary | null;
  isFeast: boolean;
  coFeastSaints: TodaySaintSummary[];
  heroPrayerCount: number;
  heroHasNovena: boolean;
  dailyPrayerBucket: DailyPrayerBucket;
  dailyPrayerShortcut: DailyPrayerShortcutItem | null;
  activeNovenas: ActiveNovenaItem[];
  upcomingFeasts: UpcomingFeastItem<TodaySaintSummary>[];
  favouriteSaintIds: string[];
  headerDate: LocalHeaderDate;
  greeting: string;
}

function compareDailyPrayers(a: DailyPrayerShortcutItem, b: DailyPrayerShortcutItem): number {
  return a.sort_order - b.sort_order || a.slug.localeCompare(b.slug);
}

/**
 * Picks the first published prayer in the active local bucket, falling back to
 * `common` if that bucket has no published entries, or `null` if none exist.
 */
export function pickDailyPrayerShortcut<T extends DailyPrayerShortcutItem>(
  prayers: readonly T[],
  bucket: DailyPrayerBucket,
): T | null {
  const published = prayers.filter((prayer) => prayer.status === undefined || prayer.status === 'published');
  const inBucket = published.filter((prayer) => prayer.category === bucket).sort(compareDailyPrayers);
  if (inBucket.length > 0) {
    return inBucket[0];
  }

  const common = published.filter((prayer) => prayer.category === 'common').sort(compareDailyPrayers);
  return common[0] ?? null;
}

/**
 * Derives active novenas shown on Today: rows with 1..8 completed days OR
 * a non-empty private intention with fewer than 9 completed days.
 */
export function deriveActiveNovenas(rows: readonly ActiveNovenaInputRow[]): ActiveNovenaItem[] {
  const items: ActiveNovenaItem[] = [];

  for (const row of rows) {
    const completedDays = Array.from({ length: 9 }, (_, index) => Boolean(row.completed_days?.[index]));
    const completedCount = completedDays.filter(Boolean).length;
    const trimmedIntention = row.intention?.trim() || null;

    const isInProgress = completedCount >= 1 && completedCount <= 8;
    const hasPendingIntention = Boolean(trimmedIntention) && completedCount < 9;

    if (!isInProgress && !hasPendingIntention) {
      continue;
    }

    const firstUnprayedIndex = completedDays.findIndex((done) => !done);
    const nextDay = firstUnprayedIndex === -1 ? 9 : firstUnprayedIndex + 1;

    items.push({
      saintId: row.saint_id,
      saintSlug: row.saintSlug,
      saintName: row.saintName,
      novenaTitle: row.novenaTitle,
      completedDays,
      completedCount,
      nextDay,
      intention: trimmedIntention,
    });
  }

  return items;
}

/**
 * Selects the next upcoming feast days (`daysUntilFeast >= 1`), strictly excluding Today's hero saint.
 */
export function pickUpcomingFeasts<T extends RotatableSaint>(
  publishedSaints: readonly T[],
  heroId: string | null | undefined,
  activeDate: CalendarDateParts,
  limit = 5,
): UpcomingFeastItem<T>[] {
  if (limit <= 0) return [];

  return publishedSaints
    .filter((saint) => saint.id !== heroId)
    .map((saint) => ({
      saint,
      daysUntil: daysUntilFeast({ month: saint.feast_month, day: saint.feast_day }, activeDate),
    }))
    .filter((item) => item.daysUntil >= 1)
    .sort(
      (a, b) =>
        a.daysUntil - b.daysUntil ||
        a.saint.feast_month - b.saint.feast_month ||
        a.saint.feast_day - b.saint.feast_day ||
        a.saint.slug.localeCompare(b.saint.slug),
    )
    .slice(0, limit);
}

export function formatCountdownLabel(daysUntil: number): string {
  if (daysUntil === 0) return 'Feast day today';
  if (daysUntil === 1) return 'Feast day tomorrow';
  return `Feast in ${daysUntil} days`;
}

export function formatLocalHeaderDate(date: CalendarDateParts): LocalHeaderDate {
  const utcDate = new Date(Date.UTC(date.year, date.month - 1, date.day));
  const weekday = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
  }).format(utcDate);
  const dateLabel = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  }).format(utcDate);

  return { weekday, dateLabel };
}

export function getGreetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

interface JoinedNovenaRow {
  saint_id: string;
  completed_days: boolean[];
  intention: string | null;
  updated_at: string;
  saint_novenas: {
    title: string;
    saints: {
      id: string;
      slug: string;
      name: string;
      status: 'draft' | 'published';
    };
  };
}

export async function loadTodayScreenData(
  supabase: SupabaseClient<Database>,
  userId: string,
  activeDate: CalendarDateParts,
  hour: number,
): Promise<TodayScreenData> {
  const [saintsResult, prayersResult, favouritesResult, novenasResult] = await Promise.all([
    supabase
      .from('saints')
      .select(
        'id, slug, name, subtitle, feast_month, feast_day, rank, teaser, background, message_quote, message_source, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary',
      )
      .eq('status', 'published')
      .order('feast_month', { ascending: true })
      .order('feast_day', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('daily_prayers')
      .select('id, slug, title, category, kind, note, sort_order')
      .eq('status', 'published')
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('user_favourites')
      .select('saint_id, saints!inner(id, status)')
      .eq('user_id', userId)
      .eq('saints.status', 'published'),
    supabase
      .from('user_novena_progress')
      .select('saint_id, completed_days, intention, updated_at, saint_novenas!inner(title, saints!inner(id, slug, name, status))')
      .eq('user_id', userId)
      .eq('saint_novenas.saints.status', 'published')
      .order('updated_at', { ascending: false }),
  ]);

  if (saintsResult.error) {
    console.error('loadTodayScreenData saints query failed', saintsResult.error.code);
  }
  if (prayersResult.error) {
    console.error('loadTodayScreenData daily_prayers query failed', prayersResult.error.code);
  }
  if (favouritesResult.error) {
    console.error('loadTodayScreenData favourites query failed', favouritesResult.error.code);
  }
  if (novenasResult.error) {
    console.error('loadTodayScreenData novenas query failed', novenasResult.error.code);
  }

  const publishedSaints = (saintsResult.data ?? []) as TodaySaintSummary[];
  const publishedPrayers = (prayersResult.data ?? []) as DailyPrayerShortcutItem[];
  const favouriteSaintIds = (favouritesResult.data ?? []).map((row) => row.saint_id);

  const novenaInputRows: ActiveNovenaInputRow[] = ((novenasResult.data ?? []) as unknown as JoinedNovenaRow[])
    .filter((row) => row.saint_novenas?.saints?.status === 'published')
    .map((row) => ({
      saint_id: row.saint_id,
      completed_days: row.completed_days,
      intention: row.intention,
      updated_at: row.updated_at,
      saintName: row.saint_novenas.saints.name,
      saintSlug: row.saint_novenas.saints.slug,
      novenaTitle: row.saint_novenas.title,
    }));

  const selection = selectSaintOfTheDay(publishedSaints, activeDate);
  const hero = selection?.saint ?? null;
  const isFeast = selection?.isFeast ?? false;
  const coFeastSaints = selection?.coFeastSaints ?? [];

  let heroPrayerCount = 0;
  let heroHasNovena = false;

  if (hero) {
    const [prayerCountResult, novenaPresenceResult] = await Promise.all([
      supabase
        .from('saint_prayers')
        .select('id, saints!inner(status)', { count: 'exact', head: true })
        .eq('saint_id', hero.id)
        .eq('saints.status', 'published'),
      supabase
        .from('saint_novenas')
        .select('id, saints!inner(status)')
        .eq('saint_id', hero.id)
        .eq('saints.status', 'published')
        .maybeSingle(),
    ]);

    if (prayerCountResult.error) {
      console.error('loadTodayScreenData hero prayers query failed', prayerCountResult.error.code);
    } else {
      heroPrayerCount = prayerCountResult.count ?? 0;
    }

    if (novenaPresenceResult.error) {
      console.error('loadTodayScreenData hero novena query failed', novenaPresenceResult.error.code);
    } else {
      heroHasNovena = Boolean(novenaPresenceResult.data);
    }
  }

  const dailyPrayerBucket = getDailyPrayerBucket(hour);
  const dailyPrayerShortcut = pickDailyPrayerShortcut(publishedPrayers, dailyPrayerBucket);
  const activeNovenas = deriveActiveNovenas(novenaInputRows);
  const upcomingFeasts = pickUpcomingFeasts(publishedSaints, hero?.id ?? null, activeDate, 5);

  return {
    publishedSaintCount: publishedSaints.length,
    hero,
    isFeast,
    coFeastSaints,
    heroPrayerCount,
    heroHasNovena,
    dailyPrayerBucket,
    dailyPrayerShortcut,
    activeNovenas,
    upcomingFeasts,
    favouriteSaintIds,
    headerDate: formatLocalHeaderDate(activeDate),
    greeting: getGreetingForHour(hour),
  };
}
