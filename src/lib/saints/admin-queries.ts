import type { SupabaseClient } from '@supabase/supabase-js';
import { selectSaintOfTheDay, type CalendarDateParts } from '@/lib/saints/rotation';
import type { Database } from '@/lib/supabase/database.types';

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

export interface AdminOverviewData {
  publishedSaintsCount: number;
  draftSaintsCount: number;
  publishedPrayersCount: number;
  draftPrayersCount: number;
  todaySaint: AdminOverviewSaint | null;
  todayIsFeast: boolean;
  recentSaints: AdminOverviewSaint[];
  recentPrayers: AdminOverviewDailyPrayer[];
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
 * saints and prayers, selects Today's Saint strictly from published saints, and
 * slices the most recently updated items.
 */
export function buildAdminOverviewData(
  saints: readonly AdminOverviewSaint[],
  dailyPrayers: readonly AdminOverviewDailyPrayer[],
  activeDate: CalendarDateParts,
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

  const selection = selectSaintOfTheDay(publishedSaints, activeDate);

  return {
    publishedSaintsCount,
    draftSaintsCount,
    publishedPrayersCount,
    draftPrayersCount,
    todaySaint: selection?.saint ?? null,
    todayIsFeast: selection?.isFeast ?? false,
    recentSaints: [...saints].sort(compareByUpdatedAtDesc).slice(0, 6),
    recentPrayers: [...dailyPrayers].sort(compareByUpdatedAtDesc).slice(0, 6),
  };
}

export async function loadAdminOverviewData(
  supabase: SupabaseClient<Database>,
  activeDate: CalendarDateParts,
): Promise<AdminOverviewData> {
  const [saintsResult, prayersResult] = await Promise.all([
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
  ]);

  if (saintsResult.error) {
    console.error('loadAdminOverviewData saints query failed', saintsResult.error.code);
  }
  if (prayersResult.error) {
    console.error('loadAdminOverviewData daily_prayers query failed', prayersResult.error.code);
  }

  const saints = (saintsResult.data ?? []) as AdminOverviewSaint[];
  const dailyPrayers = (prayersResult.data ?? []) as AdminOverviewDailyPrayer[];

  return buildAdminOverviewData(saints, dailyPrayers, activeDate);
}
