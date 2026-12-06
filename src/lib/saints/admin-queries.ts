import type { SupabaseClient } from '@supabase/supabase-js';
import { selectSaintOfTheDay, type CalendarDateParts } from '@/lib/saints/rotation';
import type { Database, NovenaDayEntry } from '@/lib/supabase/database.types';

/**
 * Persisted solely for incomplete standalone novena drafts so Postgres NOT NULL
 * and `is_valid_novena_days(days)` constraints stay satisfied while the editor
 * strips them on reopen and publish rejects them.
 */
export const DRAFT_NOVENA_OPENING_PLACEHOLDER = '(Draft opening prayer pending)';
export const DRAFT_NOVENA_INVOCATION_PLACEHOLDER = '(Draft invocation pending)';
export const DRAFT_NOVENA_DAY_THEME_PLACEHOLDER = '(Draft theme pending)';
export const DRAFT_NOVENA_DAY_TEXT_PLACEHOLDER = '(Draft reflection pending)';

export interface AdminOverviewSaint {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  feast_month: number;
  feast_day: number;
  rank: string | null;
  teaser: string | null;
  background: string;
  portrait_path: string | null;
  portrait_alt: string;
  portrait_pos_x: number;
  portrait_pos_y: number;
  tint_primary: string;
  tint_secondary: string;
  status: 'draft' | 'published';
  updated_at: string;
}

export interface AdminOverviewDailyPrayer {
  id: string;
  slug: string;
  title: string;
  category: Database['public']['Tables']['daily_prayers']['Row']['category'];
  status: 'draft' | 'published';
  updated_at: string;
}

export interface AdminStandaloneNovenaListItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  when_prayed: string | null;
  sort_order: number;
  status: 'draft' | 'published';
  published_at: string | null;
  updated_at: string;
}

export type AdminOverviewStandaloneNovena = AdminStandaloneNovenaListItem;

export interface AdminStandaloneNovenaEditorRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  when_prayed: string | null;
  opening: string[];
  closing: string[];
  invocation: string;
  days: NovenaDayEntry[];
  sort_order: number;
  status: 'draft' | 'published';
  published_at: string | null;
}

export interface AdminOverviewData {
  publishedSaintsCount: number;
  draftSaintsCount: number;
  publishedPrayersCount: number;
  draftPrayersCount: number;
  publishedStandaloneNovenasCount: number;
  draftStandaloneNovenasCount: number;
  todaySaint: AdminOverviewSaint | null;
  todayIsFeast: boolean;
  recentSaints: AdminOverviewSaint[];
  recentPrayers: AdminOverviewDailyPrayer[];
  recentStandaloneNovenas: AdminOverviewStandaloneNovena[];
}

export function cleanDraftNovenaOpening(lines: readonly string[]): string[] {
  return lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== DRAFT_NOVENA_OPENING_PLACEHOLDER);
}

export function cleanDraftNovenaInvocation(value: string): string {
  const trimmed = value.trim();
  return trimmed === DRAFT_NOVENA_INVOCATION_PLACEHOLDER ? '' : trimmed;
}

export function cleanDraftNovenaDays(
  days: ReadonlyArray<{ theme?: string | null; text?: string | null }>,
): NovenaDayEntry[] {
  return Array.from({ length: 9 }, (_, index) => {
    const raw = days[index];
    const theme = raw?.theme?.trim() ?? '';
    const text = raw?.text?.trim() ?? '';
    return {
      theme: theme === DRAFT_NOVENA_DAY_THEME_PLACEHOLDER ? '' : theme,
      text: text === DRAFT_NOVENA_DAY_TEXT_PLACEHOLDER ? '' : text,
    };
  });
}

function compareByUpdatedAtDesc(
  a: { updated_at: string; slug: string },
  b: { updated_at: string; slug: string },
): number {
  const timeA = Date.parse(a.updated_at);
  const timeB = Date.parse(b.updated_at);
  const validA = Number.isFinite(timeA) ? timeA : 0;
  const validB = Number.isFinite(timeB) ? timeB : 0;
  return validB - validA || a.slug.localeCompare(b.slug);
}

/**
 * Pure aggregator for the /admin overview dashboard: counts Draft vs Published
 * saints, prayers, and standalone novenas, selects Today's Saint strictly from
 * published saints, and slices the most recently updated items.
 */
export function buildAdminOverviewData(
  saints: readonly AdminOverviewSaint[],
  dailyPrayers: readonly AdminOverviewDailyPrayer[],
  activeDate: CalendarDateParts,
  standaloneNovenas: readonly AdminOverviewStandaloneNovena[] = [],
): AdminOverviewData {
  let publishedSaintsCount = 0;
  let draftSaintsCount = 0;
  const publishedSaints: AdminOverviewSaint[] = [];

  for (const saint of saints) {
    if (saint.status === 'published') {
      publishedSaintsCount += 1;
      publishedSaints.push(saint);
    } else {
      draftSaintsCount += 1;
    }
  }

  let publishedPrayersCount = 0;
  let draftPrayersCount = 0;
  for (const prayer of dailyPrayers) {
    if (prayer.status === 'published') {
      publishedPrayersCount += 1;
    } else {
      draftPrayersCount += 1;
    }
  }

  let publishedStandaloneNovenasCount = 0;
  let draftStandaloneNovenasCount = 0;
  for (const novena of standaloneNovenas) {
    if (novena.status === 'published') {
      publishedStandaloneNovenasCount += 1;
    } else {
      draftStandaloneNovenasCount += 1;
    }
  }

  const selection = selectSaintOfTheDay(publishedSaints, activeDate);

  return {
    publishedSaintsCount,
    draftSaintsCount,
    publishedPrayersCount,
    draftPrayersCount,
    publishedStandaloneNovenasCount,
    draftStandaloneNovenasCount,
    todaySaint: selection?.saint ?? null,
    todayIsFeast: selection?.isFeast ?? false,
    recentSaints: [...saints].sort(compareByUpdatedAtDesc).slice(0, 6),
    recentPrayers: [...dailyPrayers].sort(compareByUpdatedAtDesc).slice(0, 6),
    recentStandaloneNovenas: [...standaloneNovenas].sort(compareByUpdatedAtDesc).slice(0, 6),
  };
}

export async function loadAdminOverviewData(
  supabase: SupabaseClient<Database>,
  activeDate: CalendarDateParts,
): Promise<AdminOverviewData> {
  const [saintsResult, prayersResult, novenasResult] = await Promise.all([
    supabase
      .from('saints')
      .select(
        'id, slug, name, subtitle, feast_month, feast_day, rank, teaser, background, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary, status, updated_at',
      )
      .order('updated_at', { ascending: false }),
    supabase
      .from('daily_prayers')
      .select('id, slug, title, category, status, updated_at')
      .order('updated_at', { ascending: false }),
    supabase
      .from('standalone_novenas')
      .select('id, slug, title, subtitle, when_prayed, sort_order, status, published_at, updated_at')
      .order('updated_at', { ascending: false }),
  ]);

  if (saintsResult.error) {
    console.error('loadAdminOverviewData saints query failed', saintsResult.error.code);
  }
  if (prayersResult.error) {
    console.error('loadAdminOverviewData daily_prayers query failed', prayersResult.error.code);
  }
  if (novenasResult.error) {
    console.error('loadAdminOverviewData standalone_novenas query failed', novenasResult.error.code);
  }

  const saints = (saintsResult.data ?? []) as AdminOverviewSaint[];
  const dailyPrayers = (prayersResult.data ?? []) as AdminOverviewDailyPrayer[];
  const standaloneNovenas = (novenasResult.data ?? []) as AdminOverviewStandaloneNovena[];

  return buildAdminOverviewData(saints, dailyPrayers, activeDate, standaloneNovenas);
}

export async function loadAdminStandaloneNovenasList(
  supabase: SupabaseClient<Database>,
): Promise<{ novenas: AdminStandaloneNovenaListItem[]; hasError: boolean }> {
  const { data, error } = await supabase
    .from('standalone_novenas')
    .select('id, slug, title, subtitle, when_prayed, sort_order, status, published_at, updated_at')
    .order('sort_order', { ascending: true })
    .order('title', { ascending: true })
    .order('slug', { ascending: true });

  if (error) {
    console.error('loadAdminStandaloneNovenasList query failed', error.code);
    return { novenas: [], hasError: true };
  }

  return {
    novenas: (data ?? []) as AdminStandaloneNovenaListItem[],
    hasError: false,
  };
}

export async function loadAdminStandaloneNovenaById(
  supabase: SupabaseClient<Database>,
  id: string,
): Promise<AdminStandaloneNovenaEditorRecord | null> {
  const { data, error } = await supabase
    .from('standalone_novenas')
    .select(
      'id, slug, title, subtitle, when_prayed, opening, closing, invocation, days, sort_order, status, published_at',
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('loadAdminStandaloneNovenaById lookup failed', error.code);
    return null;
  }

  if (!data) {
    return null;
  }

  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    subtitle: data.subtitle,
    when_prayed: data.when_prayed,
    opening: data.opening,
    closing: data.closing,
    invocation: data.invocation,
    days: Array.isArray(data.days) ? data.days : [],
    sort_order: data.sort_order,
    status: data.status,
    published_at: data.published_at,
  };
}
