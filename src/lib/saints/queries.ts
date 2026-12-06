import type { Metadata } from 'next';
import type { SupabaseClient } from '@supabase/supabase-js';
import { matchesFeastQuery } from '@/lib/saints/format';
import { SLUG_PATTERN } from '@/lib/saints/schemas';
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

export type ActiveNovenaInputRow =
  | {
      kind?: 'saint';
      saint_id: string;
      completed_days: boolean[] | null;
      intention: string | null;
      updated_at?: string;
      saintName: string;
      saintSlug: string;
      novenaTitle: string;
    }
  | {
      kind: 'standalone';
      novena_id: string;
      novenaSlug: string;
      novenaTitle: string;
      subtitle: string | null;
      completed_days: boolean[] | null;
      intention: string | null;
      updated_at?: string;
    };

export interface ActiveNovenaBase {
  key: string;
  href: string;
  title: string;
  subtitle: string;
  novenaTitle: string;
  completedDays: boolean[];
  completedCount: number;
  nextDay: number;
  intention: string | null;
  updatedAt: string;
}

export interface ActiveSaintNovenaItem extends ActiveNovenaBase {
  kind: 'saint';
  saintId: string;
  saintSlug: string;
  saintName: string;
}

export interface ActiveStandaloneNovenaItem extends ActiveNovenaBase {
  kind: 'standalone';
  novenaId: string;
  novenaSlug: string;
  novenaSubtitle: string | null;
}

export type ActiveNovenaItem = ActiveSaintNovenaItem | ActiveStandaloneNovenaItem;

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

function compareUpdatedAtDesc(a: string, b: string): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;

  const parsedA = Date.parse(a);
  const parsedB = Date.parse(b);
  if (Number.isFinite(parsedA) && Number.isFinite(parsedB) && parsedA !== parsedB) {
    return parsedB - parsedA;
  }

  return b.localeCompare(a);
}

/**
 * Derives unified active novenas (saint-linked and standalone) shown on Today and Prayers:
 * rows with 1..8 completed days OR a non-empty private intention with fewer than 9 completed days,
 * sorted by `updatedAt` descending.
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
    const updatedAt = row.updated_at?.trim() ?? '';

    if (row.kind === 'standalone') {
      const cleanSubtitle = row.subtitle?.trim() || null;
      items.push({
        kind: 'standalone',
        key: `standalone:${row.novena_id}`,
        novenaId: row.novena_id,
        novenaSlug: row.novenaSlug,
        novenaSubtitle: cleanSubtitle,
        href: `/prayers/novenas/${row.novenaSlug}`,
        title: row.novenaTitle,
        subtitle: cleanSubtitle ?? 'General Devotion',
        novenaTitle: row.novenaTitle,
        completedDays,
        completedCount,
        nextDay,
        intention: trimmedIntention,
        updatedAt,
      });
      continue;
    }

    items.push({
      kind: 'saint',
      key: `saint:${row.saint_id}`,
      saintId: row.saint_id,
      saintSlug: row.saintSlug,
      saintName: row.saintName,
      href: `/saints/${row.saintSlug}/novena`,
      title: row.novenaTitle,
      subtitle: row.saintName,
      novenaTitle: row.novenaTitle,
      completedDays,
      completedCount,
      nextDay,
      intention: trimmedIntention,
      updatedAt,
    });
  }

  return items.sort((a, b) => compareUpdatedAtDesc(a.updatedAt, b.updatedAt));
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

export function formatPersonalGreeting(
  hour: number,
  firstName?: string | null,
  fallbackDisplayName?: string | null,
): string {
  const base = getGreetingForHour(hour);
  const trimmedFirst = firstName?.trim() ?? '';
  if (trimmedFirst) {
    return `${base}, ${trimmedFirst}`;
  }

  const fallbackFirst = fallbackDisplayName?.trim().split(/\s+/)[0] ?? '';
  if (fallbackFirst) {
    return `${base}, ${fallbackFirst}`;
  }

  return base;
}

export interface ReaderProfileIdentity {
  firstName: string;
  lastName: string;
  displayName: string | null;
}

export async function loadReaderProfileIdentity(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ReaderProfileIdentity> {
  const { data, error } = await supabase
    .from('profiles')
    .select('first_name, last_name, display_name')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('loadReaderProfileIdentity failed', error.code);
    return { firstName: '', lastName: '', displayName: null };
  }

  return {
    firstName: data?.first_name?.trim() ?? '',
    lastName: data?.last_name?.trim() ?? '',
    displayName: data?.display_name?.trim() || null,
  };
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

interface JoinedStandaloneNovenaProgressRow {
  novena_id: string;
  completed_days: boolean[];
  intention: string | null;
  updated_at: string;
  standalone_novenas: {
    id: string;
    slug: string;
    title: string;
    subtitle: string | null;
    status: 'draft' | 'published';
  };
}

export async function loadTodayScreenData(
  supabase: SupabaseClient<Database>,
  userId: string,
  activeDate: CalendarDateParts,
  hour: number,
): Promise<TodayScreenData> {
  const [
    saintsResult,
    prayersResult,
    favouritesResult,
    novenasResult,
    standaloneNovenasResult,
  ] = await Promise.all([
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
    supabase
      .from('user_standalone_novena_progress')
      .select(
        'novena_id, completed_days, intention, updated_at, standalone_novenas!inner(id, slug, title, subtitle, status)',
      )
      .eq('user_id', userId)
      .eq('standalone_novenas.status', 'published')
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
  if (standaloneNovenasResult.error) {
    console.error(
      'loadTodayScreenData standalone novenas query failed',
      standaloneNovenasResult.error.code,
    );
  }

  const publishedSaints = (saintsResult.data ?? []) as TodaySaintSummary[];
  const publishedPrayers = (prayersResult.data ?? []) as DailyPrayerShortcutItem[];
  const favouriteSaintIds = (favouritesResult.data ?? []).map((row) => row.saint_id);

  const saintNovenaInputRows: ActiveNovenaInputRow[] = (
    (novenasResult.data ?? []) as unknown as JoinedNovenaRow[]
  )
    .filter((row) => row.saint_novenas?.saints?.status === 'published')
    .map((row) => ({
      kind: 'saint' as const,
      saint_id: row.saint_id,
      completed_days: row.completed_days,
      intention: row.intention,
      updated_at: row.updated_at,
      saintName: row.saint_novenas.saints.name,
      saintSlug: row.saint_novenas.saints.slug,
      novenaTitle: row.saint_novenas.title,
    }));

  const standaloneNovenaInputRows: ActiveNovenaInputRow[] = (
    (standaloneNovenasResult.data ?? []) as unknown as JoinedStandaloneNovenaProgressRow[]
  )
    .filter((row) => row.standalone_novenas?.status === 'published')
    .map((row) => ({
      kind: 'standalone' as const,
      novena_id: row.novena_id,
      novenaSlug: row.standalone_novenas.slug,
      novenaTitle: row.standalone_novenas.title,
      subtitle: row.standalone_novenas.subtitle,
      completed_days: row.completed_days,
      intention: row.intention,
      updated_at: row.updated_at,
    }));

  const novenaInputRows: ActiveNovenaInputRow[] = [
    ...saintNovenaInputRows,
    ...standaloneNovenaInputRows,
  ];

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

export interface SaintLibraryItem extends RotatableSaint {
  name: string;
  subtitle: string | null;
  rank: string | null;
  patron_of: string[];
  teaser: string | null;
  background: string;
  portrait_path: string | null;
  portrait_alt: string;
  portrait_pos_x: number;
  portrait_pos_y: number;
  tint_primary: string;
  tint_secondary: string;
}

export interface SaintsLibraryFilterOptions {
  query?: string;
  month?: number | null;
  patronage?: string | null;
}

export interface SaintsLibraryData {
  saints: SaintLibraryItem[];
  favouriteSaintIds: string[];
}

export type PublicSaintOgPreview =
  Database['public']['Functions']['get_saint_og_preview']['Returns'][number];

export interface SaintPrayerSummary {
  id: string;
  slug: string;
  title: string;
  kind: string;
  note: string | null;
  sort_order: number;
}

export interface SaintNovenaSummary {
  id: string;
  title: string;
  when_prayed: string | null;
}

export interface CommonDailyPrayerSummary {
  id: string;
  slug: string;
  title: string;
  kind: string;
  note: string | null;
}

export interface SaintDetailRecord extends SaintLibraryItem {
  lived: string | null;
  honours: string | null;
  life: string[];
  message_quote: string | null;
  message_source: string | null;
  message_text: string | null;
  portrait_credit: string | null;
  source_url: string | null;
}

export interface SaintDetailData {
  saint: SaintDetailRecord;
  prayers: SaintPrayerSummary[];
  novena: SaintNovenaSummary | null;
  isFavourite: boolean;
  completedDays: boolean[];
  commonPrayers: CommonDailyPrayerSummary[];
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Collects unique non-empty trimmed patronage tags across published saints, sorted alphabetically.
 */
export function derivePatronageTags(
  saints: readonly Pick<SaintLibraryItem, 'patron_of'>[],
): string[] {
  const tags = new Set<string>();
  for (const saint of saints) {
    for (const rawTag of saint.patron_of) {
      const trimmed = rawTag.trim();
      if (trimmed) {
        tags.add(trimmed);
      }
    }
  }
  return Array.from(tags).sort((a, b) => a.localeCompare(b));
}

/**
 * Filters the Saints Library catalog by feast month, patronage chip, and
 * diacritic-insensitive search across name, subtitle, patronage, and feast dates.
 */
export function filterSaintsCatalog<
  T extends Pick<SaintLibraryItem, 'name' | 'subtitle' | 'patron_of' | 'feast_month' | 'feast_day'>,
>(saints: readonly T[], options: SaintsLibraryFilterOptions): T[] {
  const monthFilter = options.month && options.month >= 1 && options.month <= 12 ? options.month : null;
  const patronageFilter = options.patronage?.trim().toLowerCase() || null;
  const cleanQuery = options.query?.trim() || '';
  const normalizedQuery = cleanQuery ? normalizeSearchText(cleanQuery) : '';

  return saints.filter((saint) => {
    if (monthFilter !== null && saint.feast_month !== monthFilter) {
      return false;
    }

    if (
      patronageFilter !== null &&
      !saint.patron_of.some((tag) => tag.trim().toLowerCase() === patronageFilter)
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    if (normalizeSearchText(saint.name).includes(normalizedQuery)) {
      return true;
    }

    if (saint.subtitle && normalizeSearchText(saint.subtitle).includes(normalizedQuery)) {
      return true;
    }

    if (saint.patron_of.some((tag) => normalizeSearchText(tag).includes(normalizedQuery))) {
      return true;
    }

    return matchesFeastQuery(saint.feast_month, saint.feast_day, cleanQuery);
  });
}

/**
 * Builds Next.js Open Graph / Twitter metadata from a public `get_saint_og_preview` row,
 * or returns generic non-leaking sign-in metadata with `noindex` when unavailable.
 */
export function buildSaintOgMetadata(
  preview: PublicSaintOgPreview | null,
  slug: string,
): Metadata {
  if (!preview) {
    return {
      title: 'SAINTLY',
      description: 'Sign in to read saint stories, daily prayers, and novenas on SAINTLY.',
      robots: { index: false },
    };
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
  const targetSlug = preview.slug || slug;
  const quote = preview.message_quote?.trim();
  const description = quote
    ? `“${quote}” — ${preview.name}`
    : preview.teaser?.trim() ||
      preview.fallback_excerpt?.trim() ||
      `Read the story and prayers of ${preview.name} on SAINTLY.`;
  const ogTitle = `${preview.name} · SAINTLY`;
  const pageUrl = new URL(`/saints/${targetSlug}`, baseUrl).toString();
  const ogImageUrl = new URL(`/api/og/saint/${targetSlug}`, baseUrl).toString();

  return {
    title: preview.name,
    description,
    openGraph: {
      title: ogTitle,
      description,
      type: 'article',
      url: pageUrl,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: preview.name,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description,
      images: [ogImageUrl],
    },
  };
}

export async function loadPublicSaintOgPreview(
  supabase: SupabaseClient<Database>,
  slug: string,
): Promise<PublicSaintOgPreview | null> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug || !SLUG_PATTERN.test(trimmedSlug)) {
    return null;
  }

  try {
    const { data, error } = await supabase.rpc('get_saint_og_preview', { p_slug: trimmedSlug });
    if (error) {
      console.warn(
        'loadPublicSaintOgPreview failed',
        error.code || error.message || 'unknown',
      );
      return null;
    }
    return data?.[0] ?? null;
  } catch (err) {
    console.warn(
      'loadPublicSaintOgPreview failed',
      err instanceof Error ? err.message : 'unknown',
    );
    return null;
  }
}

export async function loadSaintsLibraryData(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<SaintsLibraryData> {
  const [saintsResult, favouritesResult] = await Promise.all([
    supabase
      .from('saints')
      .select(
        'id, slug, name, subtitle, feast_month, feast_day, rank, patron_of, teaser, background, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary',
      )
      .eq('status', 'published')
      .order('feast_month', { ascending: true })
      .order('feast_day', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('user_favourites')
      .select('saint_id, saints!inner(id)')
      .eq('user_id', userId)
      .eq('saints.status', 'published'),
  ]);

  if (saintsResult.error) {
    console.error('loadSaintsLibraryData saints query failed', saintsResult.error.code);
  }
  if (favouritesResult.error) {
    console.error('loadSaintsLibraryData favourites query failed', favouritesResult.error.code);
  }

  return {
    saints: (saintsResult.data ?? []) as SaintLibraryItem[],
    favouriteSaintIds: (favouritesResult.data ?? []).map((row) => row.saint_id),
  };
}

export async function loadSaintDetailData(
  supabase: SupabaseClient<Database>,
  userId: string,
  slug: string,
): Promise<SaintDetailData | null> {
  const { data: saint, error: saintError } = await supabase
    .from('saints')
    .select(
      'id, slug, name, subtitle, feast_month, feast_day, rank, lived, patron_of, honours, teaser, background, life, message_quote, message_source, message_text, portrait_path, portrait_alt, portrait_credit, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary, source_url',
    )
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();

  if (saintError) {
    console.error('loadSaintDetailData saint query failed', saintError.code);
    return null;
  }

  if (!saint) {
    return null;
  }

  const [prayersResult, novenaResult, favouriteResult, progressResult, commonPrayersResult] =
    await Promise.all([
      supabase
        .from('saint_prayers')
        .select('id, slug, title, kind, note, sort_order')
        .eq('saint_id', saint.id)
        .order('sort_order', { ascending: true })
        .order('slug', { ascending: true }),
      supabase
        .from('saint_novenas')
        .select('id, title, when_prayed')
        .eq('saint_id', saint.id)
        .maybeSingle(),
      supabase
        .from('user_favourites')
        .select('saint_id')
        .eq('user_id', userId)
        .eq('saint_id', saint.id)
        .maybeSingle(),
      supabase
        .from('user_novena_progress')
        .select('completed_days')
        .eq('user_id', userId)
        .eq('saint_id', saint.id)
        .maybeSingle(),
      supabase
        .from('daily_prayers')
        .select('id, slug, title, kind, note')
        .eq('status', 'published')
        .eq('category', 'common')
        .order('sort_order', { ascending: true })
        .limit(3),
    ]);

  if (prayersResult.error) {
    console.error('loadSaintDetailData prayers query failed', prayersResult.error.code);
  }
  if (novenaResult.error) {
    console.error('loadSaintDetailData novena query failed', novenaResult.error.code);
  }
  if (favouriteResult.error) {
    console.error('loadSaintDetailData favourite query failed', favouriteResult.error.code);
  }
  if (progressResult.error) {
    console.error('loadSaintDetailData novena progress query failed', progressResult.error.code);
  }
  if (commonPrayersResult.error) {
    console.error('loadSaintDetailData common prayers query failed', commonPrayersResult.error.code);
  }

  const completedDays = Array.from({ length: 9 }, (_, index) =>
    Boolean(progressResult.data?.completed_days?.[index]),
  );

  return {
    saint: saint as SaintDetailRecord,
    prayers: (prayersResult.data ?? []) as SaintPrayerSummary[],
    novena: (novenaResult.data ?? null) as SaintNovenaSummary | null,
    isFavourite: Boolean(favouriteResult.data),
    completedDays,
    commonPrayers: (commonPrayersResult.data ?? []) as CommonDailyPrayerSummary[],
  };
}
