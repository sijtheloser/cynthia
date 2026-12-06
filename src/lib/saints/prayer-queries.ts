import type { Metadata } from 'next';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  deriveActiveNovenas,
  type ActiveNovenaInputRow,
  type ActiveNovenaItem,
  type DailyPrayerCategory,
} from '@/lib/saints/queries';
import { selectSaintOfTheDay, type CalendarDateParts } from '@/lib/saints/rotation';
import { SLUG_PATTERN } from '@/lib/saints/schemas';
import type { Database } from '@/lib/supabase/database.types';

export type RawPrayerOgPreview =
  Database['public']['Functions']['get_prayer_og_preview']['Returns'][number];

export interface PublicPrayerOgPreview {
  title: string;
  subtitle: string | null;
}

export interface DailyPrayerCatalogItem {
  id: string;
  slug: string;
  title: string;
  category: DailyPrayerCategory;
  kind: string;
  note: string | null;
  sort_order: number;
}

export interface HubSaintSummary {
  id: string;
  slug: string;
  name: string;
  feast_month: number;
  feast_day: number;
  portrait_path: string | null;
  portrait_alt: string;
  portrait_pos_x: number;
  portrait_pos_y: number;
  tint_primary: string;
  tint_secondary: string;
}

export interface SaintPrayerCatalogItem {
  id: string;
  saint_id: string;
  slug: string;
  title: string;
  kind: string;
  note: string | null;
  sort_order: number;
}

export interface SaintPrayerGroup {
  saint: HubSaintSummary;
  isSaintOfTheDay: boolean;
  prayers: SaintPrayerCatalogItem[];
}

export interface SaintNovenaCatalogItem {
  id: string;
  saintId: string;
  title: string;
  whenPrayed: string | null;
  saint: HubSaintSummary;
  isSaintOfTheDay: boolean;
  completedDays: boolean[];
  completedCount: number;
  nextDay: number;
  hasIntention: boolean;
}

export interface StandaloneNovenaCatalogItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  whenPrayed: string | null;
  sortOrder: number;
  completedDays: boolean[];
  completedCount: number;
  nextDay: number;
  hasIntention: boolean;
}

export interface PrayersHubData {
  dailyPrayers: DailyPrayerCatalogItem[];
  activeNovenas: ActiveNovenaItem[];
  standaloneNovenas: StandaloneNovenaCatalogItem[];
  saintNovenas: SaintNovenaCatalogItem[];
  saintPrayerGroups: SaintPrayerGroup[];
  todaySaintId: string | null;
}

export interface DailyPrayerReaderRecord {
  id: string;
  slug: string;
  title: string;
  category: DailyPrayerCategory;
  kind: string;
  note: string | null;
  text: string[];
}

export interface DailyPrayerReaderData {
  prayer: DailyPrayerReaderRecord;
  readerStep: number;
}

export interface SaintPrayerReaderRecord {
  id: string;
  saint_id: string;
  slug: string;
  title: string;
  kind: string;
  note: string | null;
  text: string[];
}

export interface SaintPrayerReaderData {
  saint: {
    id: string;
    slug: string;
    name: string;
  };
  prayer: SaintPrayerReaderRecord;
  hasNovena: boolean;
  readerStep: number;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function clampReaderStep(rawStep: number | null | undefined): number {
  if (typeof rawStep !== 'number' || !Number.isInteger(rawStep)) {
    return 1;
  }
  return Math.max(0, Math.min(3, rawStep));
}

function compareSaints(a: HubSaintSummary, b: HubSaintSummary): number {
  return (
    a.feast_month - b.feast_month ||
    a.feast_day - b.feast_day ||
    a.slug.localeCompare(b.slug)
  );
}

/**
 * Loads safe public Open Graph preview data for a published daily or saint prayer.
 * Returns `null` when missing or `draft` (guarding against Postgres scalar subquery
 * rows where `title` is `null`).
 */
export async function loadPublicPrayerOgPreview(
  supabase: SupabaseClient<Database>,
  slug: string,
  saintSlug?: string,
): Promise<PublicPrayerOgPreview | null> {
  const trimmedSlug = slug.trim();
  const trimmedSaintSlug = saintSlug?.trim();
  if (
    !trimmedSlug ||
    !SLUG_PATTERN.test(trimmedSlug) ||
    (trimmedSaintSlug && !SLUG_PATTERN.test(trimmedSaintSlug))
  ) {
    return null;
  }

  try {
    const { data, error } = await supabase.rpc('get_prayer_og_preview', {
      p_slug: trimmedSlug,
      ...(trimmedSaintSlug ? { p_saint_slug: trimmedSaintSlug } : {}),
    });

    if (error) {
      console.warn(
        'loadPublicPrayerOgPreview failed',
        error.code || error.message || 'unknown',
      );
      return null;
    }

    const row = data?.[0];
    const title = row?.title?.trim();
    if (!row || !title) {
      return null;
    }

    return {
      title,
      subtitle: row.subtitle?.trim() || null,
    };
  } catch (err) {
    console.warn(
      'loadPublicPrayerOgPreview failed',
      err instanceof Error ? err.message : 'unknown',
    );
    return null;
  }
}

/**
 * Builds Open Graph & Twitter metadata for a prayer route, emitting non-leaking
 * `noindex` metadata when the preview is unavailable or draft.
 */
export function buildPrayerOgMetadata(
  preview: PublicPrayerOgPreview | RawPrayerOgPreview | null,
  path: string,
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
  const description = subtitle
    ? `${title} · ${subtitle} on SAINTLY.`
    : `Pray ${title} on SAINTLY.`;
  const ogTitle = `${title} · SAINTLY`;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const pageUrl = new URL(normalizedPath, baseUrl).toString();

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

/**
 * Diacritic-insensitive NFKD filter across saint name, prayer title, kind, and note.
 */
export function groupAndFilterSaintPrayers(
  groups: readonly SaintPrayerGroup[],
  query: string,
): SaintPrayerGroup[] {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return [...groups];
  }

  const needle = normalizeSearchText(cleanQuery);
  const filtered: SaintPrayerGroup[] = [];

  for (const group of groups) {
    if (normalizeSearchText(group.saint.name).includes(needle)) {
      filtered.push(group);
      continue;
    }

    const matchingPrayers = group.prayers.filter((prayer) => {
      if (normalizeSearchText(prayer.title).includes(needle)) return true;
      if (normalizeSearchText(prayer.kind).includes(needle)) return true;
      if (prayer.note && normalizeSearchText(prayer.note).includes(needle)) return true;
      return false;
    });

    if (matchingPrayers.length > 0) {
      filtered.push({
        ...group,
        prayers: matchingPrayers,
      });
    }
  }

  return filtered;
}

interface JoinedSaintWithStatus extends HubSaintSummary {
  status: 'draft' | 'published';
}

interface JoinedSaintPrayerRow extends SaintPrayerCatalogItem {
  saints: JoinedSaintWithStatus;
}

interface JoinedSaintNovenaRow {
  id: string;
  saint_id: string;
  title: string;
  when_prayed: string | null;
  saints: JoinedSaintWithStatus;
}

interface JoinedUserNovenaProgressRow {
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

interface JoinedUserStandaloneNovenaProgressRow {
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

interface PublishedStandaloneNovenaRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  when_prayed: string | null;
  sort_order: number;
}

export async function loadPrayersHubData(
  supabase: SupabaseClient<Database>,
  userId: string,
  activeDate: CalendarDateParts,
): Promise<PrayersHubData> {
  const [
    dailyPrayersResult,
    saintsResult,
    saintPrayersResult,
    saintNovenasResult,
    progressResult,
    standaloneNovenasResult,
    standaloneProgressResult,
  ] = await Promise.all([
    supabase
      .from('daily_prayers')
      .select('id, slug, title, category, kind, note, sort_order')
      .eq('status', 'published')
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('saints')
      .select(
        'id, slug, name, feast_month, feast_day, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary',
      )
      .eq('status', 'published')
      .order('feast_month', { ascending: true })
      .order('feast_day', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('saint_prayers')
      .select(
        'id, saint_id, slug, title, kind, note, sort_order, saints!inner(id, slug, name, feast_month, feast_day, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary, status)',
      )
      .eq('saints.status', 'published')
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('saint_novenas')
      .select(
        'id, saint_id, title, when_prayed, saints!inner(id, slug, name, feast_month, feast_day, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary, status)',
      )
      .eq('saints.status', 'published'),
    supabase
      .from('user_novena_progress')
      .select(
        'saint_id, completed_days, intention, updated_at, saint_novenas!inner(title, saints!inner(id, slug, name, status))',
      )
      .eq('user_id', userId)
      .eq('saint_novenas.saints.status', 'published')
      .order('updated_at', { ascending: false }),
    supabase
      .from('standalone_novenas')
      .select('id, slug, title, subtitle, when_prayed, sort_order')
      .eq('status', 'published')
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('user_standalone_novena_progress')
      .select(
        'novena_id, completed_days, intention, updated_at, standalone_novenas!inner(id, slug, title, subtitle, status)',
      )
      .eq('user_id', userId)
      .eq('standalone_novenas.status', 'published')
      .order('updated_at', { ascending: false }),
  ]);

  if (dailyPrayersResult.error) {
    console.error('loadPrayersHubData daily_prayers query failed', dailyPrayersResult.error.code);
  }
  if (saintsResult.error) {
    console.error('loadPrayersHubData saints query failed', saintsResult.error.code);
  }
  if (saintPrayersResult.error) {
    console.error('loadPrayersHubData saint_prayers query failed', saintPrayersResult.error.code);
  }
  if (saintNovenasResult.error) {
    console.error('loadPrayersHubData saint_novenas query failed', saintNovenasResult.error.code);
  }
  if (progressResult.error) {
    console.error('loadPrayersHubData progress query failed', progressResult.error.code);
  }
  if (standaloneNovenasResult.error) {
    console.error(
      'loadPrayersHubData standalone_novenas query failed',
      standaloneNovenasResult.error.code,
    );
  }
  if (standaloneProgressResult.error) {
    console.error(
      'loadPrayersHubData standalone progress query failed',
      standaloneProgressResult.error.code,
    );
  }

  const publishedSaints = (saintsResult.data ?? []) as HubSaintSummary[];
  const todaySelection = selectSaintOfTheDay(publishedSaints, activeDate);
  const todaySaintId = todaySelection?.saint.id ?? null;

  const progressRows = ((progressResult.data ?? []) as unknown as JoinedUserNovenaProgressRow[]).filter(
    (row) => row.saint_novenas?.saints?.status === 'published',
  );

  const progressBySaintId = new Map<string, JoinedUserNovenaProgressRow>();
  for (const row of progressRows) {
    progressBySaintId.set(row.saint_id, row);
  }

  const standaloneProgressRows = (
    (standaloneProgressResult.data ?? []) as unknown as JoinedUserStandaloneNovenaProgressRow[]
  ).filter((row) => row.standalone_novenas?.status === 'published');

  const standaloneProgressById = new Map<string, JoinedUserStandaloneNovenaProgressRow>();
  for (const row of standaloneProgressRows) {
    standaloneProgressById.set(row.novena_id, row);
  }

  const activeNovenaInputRows: ActiveNovenaInputRow[] = [
    ...progressRows.map((row) => ({
      kind: 'saint' as const,
      saint_id: row.saint_id,
      completed_days: row.completed_days,
      intention: row.intention,
      updated_at: row.updated_at,
      saintName: row.saint_novenas.saints.name,
      saintSlug: row.saint_novenas.saints.slug,
      novenaTitle: row.saint_novenas.title,
    })),
    ...standaloneProgressRows.map((row) => ({
      kind: 'standalone' as const,
      novena_id: row.novena_id,
      novenaSlug: row.standalone_novenas.slug,
      novenaTitle: row.standalone_novenas.title,
      subtitle: row.standalone_novenas.subtitle,
      completed_days: row.completed_days,
      intention: row.intention,
      updated_at: row.updated_at,
    })),
  ];
  const activeNovenas = deriveActiveNovenas(activeNovenaInputRows);

  const standaloneNovenas: StandaloneNovenaCatalogItem[] = (
    (standaloneNovenasResult.data ?? []) as PublishedStandaloneNovenaRow[]
  )
    .map((row) => {
      const progress = standaloneProgressById.get(row.id);
      const completedDays = Array.from({ length: 9 }, (_, index) =>
        Boolean(progress?.completed_days?.[index]),
      );
      const completedCount = completedDays.filter(Boolean).length;
      const firstUnprayedIndex = completedDays.findIndex((done) => !done);
      const nextDay = firstUnprayedIndex === -1 ? 9 : firstUnprayedIndex + 1;

      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        subtitle: row.subtitle,
        whenPrayed: row.when_prayed,
        sortOrder: row.sort_order,
        completedDays,
        completedCount,
        nextDay,
        hasIntention: Boolean(progress?.intention?.trim()),
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug));

  const saintNovenas: SaintNovenaCatalogItem[] = (
    (saintNovenasResult.data ?? []) as unknown as JoinedSaintNovenaRow[]
  )
    .filter((row) => row.saints?.status === 'published')
    .map((row) => {
      const progress = progressBySaintId.get(row.saint_id);
      const completedDays = Array.from({ length: 9 }, (_, index) =>
        Boolean(progress?.completed_days?.[index]),
      );
      const completedCount = completedDays.filter(Boolean).length;
      const firstUnprayedIndex = completedDays.findIndex((done) => !done);
      const nextDay = firstUnprayedIndex === -1 ? 9 : firstUnprayedIndex + 1;

      return {
        id: row.id,
        saintId: row.saint_id,
        title: row.title,
        whenPrayed: row.when_prayed,
        saint: {
          id: row.saints.id,
          slug: row.saints.slug,
          name: row.saints.name,
          feast_month: row.saints.feast_month,
          feast_day: row.saints.feast_day,
          portrait_path: row.saints.portrait_path,
          portrait_alt: row.saints.portrait_alt,
          portrait_pos_x: row.saints.portrait_pos_x,
          portrait_pos_y: row.saints.portrait_pos_y,
          tint_primary: row.saints.tint_primary,
          tint_secondary: row.saints.tint_secondary,
        },
        isSaintOfTheDay: row.saints.id === todaySaintId,
        completedDays,
        completedCount,
        nextDay,
        hasIntention: Boolean(progress?.intention?.trim()),
      };
    })
    .sort((a, b) => {
      if (a.isSaintOfTheDay !== b.isSaintOfTheDay) {
        return a.isSaintOfTheDay ? -1 : 1;
      }
      return compareSaints(a.saint, b.saint);
    });

  const groupMap = new Map<string, SaintPrayerGroup>();
  for (const row of (saintPrayersResult.data ?? []) as unknown as JoinedSaintPrayerRow[]) {
    if (row.saints?.status !== 'published') continue;
    let group = groupMap.get(row.saint_id);
    if (!group) {
      group = {
        saint: {
          id: row.saints.id,
          slug: row.saints.slug,
          name: row.saints.name,
          feast_month: row.saints.feast_month,
          feast_day: row.saints.feast_day,
          portrait_path: row.saints.portrait_path,
          portrait_alt: row.saints.portrait_alt,
          portrait_pos_x: row.saints.portrait_pos_x,
          portrait_pos_y: row.saints.portrait_pos_y,
          tint_primary: row.saints.tint_primary,
          tint_secondary: row.saints.tint_secondary,
        },
        isSaintOfTheDay: row.saints.id === todaySaintId,
        prayers: [],
      };
      groupMap.set(row.saint_id, group);
    }

    group.prayers.push({
      id: row.id,
      saint_id: row.saint_id,
      slug: row.slug,
      title: row.title,
      kind: row.kind,
      note: row.note,
      sort_order: row.sort_order,
    });
  }

  const saintPrayerGroups = Array.from(groupMap.values())
    .map((group) => ({
      ...group,
      prayers: [...group.prayers].sort(
        (a, b) => a.sort_order - b.sort_order || a.slug.localeCompare(b.slug),
      ),
    }))
    .sort((a, b) => {
      if (a.isSaintOfTheDay !== b.isSaintOfTheDay) {
        return a.isSaintOfTheDay ? -1 : 1;
      }
      return compareSaints(a.saint, b.saint);
    });

  return {
    dailyPrayers: (dailyPrayersResult.data ?? []) as DailyPrayerCatalogItem[],
    activeNovenas,
    standaloneNovenas,
    saintNovenas,
    saintPrayerGroups,
    todaySaintId,
  };
}

export async function loadDailyPrayerReaderData(
  supabase: SupabaseClient<Database>,
  userId: string,
  slug: string,
): Promise<DailyPrayerReaderData | null> {
  const [prayerResult, profileResult] = await Promise.all([
    supabase
      .from('daily_prayers')
      .select('id, slug, title, category, kind, note, text')
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle(),
    supabase.from('profiles').select('reader_step').eq('id', userId).maybeSingle(),
  ]);

  if (prayerResult.error) {
    console.error('loadDailyPrayerReaderData prayer query failed', prayerResult.error.code);
    return null;
  }
  if (!prayerResult.data) {
    return null;
  }
  if (profileResult.error) {
    console.error('loadDailyPrayerReaderData profile query failed', profileResult.error.code);
  }

  return {
    prayer: prayerResult.data as DailyPrayerReaderRecord,
    readerStep: clampReaderStep(profileResult.data?.reader_step),
  };
}

export async function loadSaintPrayerReaderData(
  supabase: SupabaseClient<Database>,
  userId: string,
  saintSlug: string,
  prayerSlug: string,
): Promise<SaintPrayerReaderData | null> {
  const [saintResult, profileResult] = await Promise.all([
    supabase
      .from('saints')
      .select('id, slug, name')
      .eq('slug', saintSlug)
      .eq('status', 'published')
      .maybeSingle(),
    supabase.from('profiles').select('reader_step').eq('id', userId).maybeSingle(),
  ]);

  if (saintResult.error) {
    console.error('loadSaintPrayerReaderData saint query failed', saintResult.error.code);
    return null;
  }
  if (!saintResult.data) {
    return null;
  }
  if (profileResult.error) {
    console.error('loadSaintPrayerReaderData profile query failed', profileResult.error.code);
  }

  const [prayerResult, novenaResult] = await Promise.all([
    supabase
      .from('saint_prayers')
      .select('id, saint_id, slug, title, kind, note, text')
      .eq('saint_id', saintResult.data.id)
      .eq('slug', prayerSlug)
      .maybeSingle(),
    supabase
      .from('saint_novenas')
      .select('id')
      .eq('saint_id', saintResult.data.id)
      .maybeSingle(),
  ]);

  if (prayerResult.error) {
    console.error('loadSaintPrayerReaderData prayer query failed', prayerResult.error.code);
    return null;
  }
  if (!prayerResult.data) {
    return null;
  }
  if (novenaResult.error) {
    console.error('loadSaintPrayerReaderData novena query failed', novenaResult.error.code);
  }

  return {
    saint: saintResult.data,
    prayer: prayerResult.data as SaintPrayerReaderRecord,
    hasNovena: Boolean(novenaResult.data),
    readerStep: clampReaderStep(profileResult.data?.reader_step),
  };
}
