import { unstable_cache } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SLUG_PATTERN } from '@/lib/saints/schemas';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import type { Database, NovenaDayEntry } from '@/lib/supabase/database.types';

export const CATALOG_CACHE_TTL_SECONDS = 300;

export const CATALOG_TAGS = {
  saints: 'catalog:saints',
  prayers: 'catalog:prayers',
  novenas: 'catalog:novenas',
} as const;

export function saintDetailTag(slug: string): string {
  return `catalog:saint:${slug.trim()}`;
}

export function dailyPrayerDetailTag(slug: string): string {
  return `catalog:daily-prayer:${slug.trim()}`;
}

export function standaloneNovenaDetailTag(slug: string): string {
  return `catalog:standalone-novena:${slug.trim()}`;
}

export function canUseSharedCatalogCache(): boolean {
  return (
    typeof window === 'undefined' &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

export type CachedDailyPrayerCategory = Database['public']['Tables']['daily_prayers']['Row']['category'];

export interface CachedSaintIndexItem {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  feast_month: number;
  feast_day: number;
  rank: string | null;
  patron_of: string[];
  teaser: string | null;
  message_quote: string | null;
  message_source: string | null;
  portrait_path: string | null;
  portrait_alt: string;
  portrait_pos_x: number;
  portrait_pos_y: number;
  portrait_has_thumb?: boolean;
  tint_primary: string;
  tint_secondary: string;
}

export interface CachedDailyPrayerIndexItem {
  id: string;
  slug: string;
  title: string;
  category: CachedDailyPrayerCategory;
  kind: string;
  note: string | null;
  sort_order: number;
}

export interface CachedSaintPrayerIndexItem {
  id: string;
  saint_id: string;
  slug: string;
  title: string;
  kind: string;
  note: string | null;
  sort_order: number;
}

export interface CachedSaintNovenaIndexItem {
  id: string;
  saint_id: string;
  title: string;
  when_prayed: string | null;
}

export interface CachedStandaloneNovenaIndexItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  when_prayed: string | null;
  sort_order: number;
}

export interface CachedSaintDetailRecord extends CachedSaintIndexItem {
  background: string;
  lived: string | null;
  honours: string | null;
  life: string[];
  message_text: string | null;
  portrait_credit: string | null;
  source_url: string | null;
}

export interface CachedSaintPrayerSummary {
  id: string;
  slug: string;
  title: string;
  kind: string;
  note: string | null;
  sort_order: number;
}

export interface CachedSaintNovenaSummary {
  id: string;
  title: string;
  when_prayed: string | null;
}

export interface CachedSaintDetail {
  saint: CachedSaintDetailRecord;
  prayers: CachedSaintPrayerSummary[];
  novena: CachedSaintNovenaSummary | null;
}

export interface CachedDailyPrayerDetail {
  id: string;
  slug: string;
  title: string;
  category: CachedDailyPrayerCategory;
  kind: string;
  note: string | null;
  text: string[];
}

export interface CachedSaintPrayerDetail {
  saint: {
    id: string;
    slug: string;
    name: string;
  };
  prayer: {
    id: string;
    saint_id: string;
    slug: string;
    title: string;
    kind: string;
    note: string | null;
    text: string[];
  };
  hasNovena: boolean;
}

export interface CachedSaintNovenaDetail {
  saint: {
    id: string;
    slug: string;
    name: string;
    subtitle: string | null;
    feast_month: number;
    feast_day: number;
  };
  novena: {
    id: string;
    title: string;
    when_prayed: string | null;
    opening: string[];
    closing: string[];
    invocation: string;
    days: NovenaDayEntry[];
  };
}

export interface CachedStandaloneNovenaDetail {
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

interface JoinedStatusRef {
  status: 'draft' | 'published';
}

interface JoinedSaintPrayerRow extends CachedSaintPrayerIndexItem {
  saints?: JoinedStatusRef | JoinedStatusRef[] | null;
}

interface JoinedSaintNovenaRow extends CachedSaintNovenaIndexItem {
  saints?: JoinedStatusRef | JoinedStatusRef[] | null;
}

const SAINT_PRAYERS_PAGE_SIZE = 1000;

function isJoinedSaintPublished(
  saintsRef: JoinedStatusRef | JoinedStatusRef[] | null | undefined,
): boolean {
  const entry = Array.isArray(saintsRef) ? saintsRef[0] : saintsRef;
  return entry?.status === 'published';
}

function normalizeNovenaDays(rawDays: readonly NovenaDayEntry[] | null | undefined): NovenaDayEntry[] {
  return Array.from({ length: 9 }, (_, index) => {
    const entry = rawDays?.[index];
    const theme =
      typeof entry?.theme === 'string' && entry.theme.trim()
        ? entry.theme.trim()
        : `Day ${index + 1}`;
    const text = typeof entry?.text === 'string' ? entry.text : '';
    return { theme, text };
  });
}

async function runCatalogCache<T>(
  label: string,
  keyParts: string[],
  tags: string[],
  fallbackClient: SupabaseClient<Database>,
  emptyValue: T,
  loader: (client: SupabaseClient<Database>) => Promise<T>,
): Promise<T> {
  if (!canUseSharedCatalogCache()) {
    try {
      return await loader(fallbackClient);
    } catch (err) {
      console.error(label, err instanceof Error ? err.message : 'unknown');
      return emptyValue;
    }
  }

  try {
    const cachedLoader = unstable_cache(
      async () => loader(createAdminSupabaseClient()),
      keyParts,
      {
        revalidate: CATALOG_CACHE_TTL_SECONDS,
        tags,
      },
    );
    return await cachedLoader();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('incrementalCache')) {
      try {
        return await loader(fallbackClient);
      } catch (fallbackErr) {
        console.error(label, fallbackErr instanceof Error ? fallbackErr.message : 'unknown');
        return emptyValue;
      }
    }

    console.error(label, message || 'unknown');
    return emptyValue;
  }
}

export async function getCachedSaintsIndex(
  fallbackClient: SupabaseClient<Database>,
): Promise<CachedSaintIndexItem[]> {
  return runCatalogCache(
    'getCachedSaintsIndex failed',
    ['catalog:saints-index'],
    [CATALOG_TAGS.saints],
    fallbackClient,
    [],
    async (client) => {
      const { data, error } = await client
        .from('saints')
        .select(
          'id, slug, name, subtitle, feast_month, feast_day, rank, patron_of, teaser, message_quote, message_source, portrait_path, portrait_alt, portrait_pos_x, portrait_pos_y, portrait_has_thumb, tint_primary, tint_secondary',
        )
        .eq('status', 'published')
        .order('feast_month', { ascending: true })
        .order('feast_day', { ascending: true })
        .order('slug', { ascending: true });

      if (error) {
        throw new Error(`saints index query failed (${error.code || error.message})`);
      }

      return (data ?? []) as CachedSaintIndexItem[];
    },
  );
}

export async function getCachedDailyPrayersIndex(
  fallbackClient: SupabaseClient<Database>,
): Promise<CachedDailyPrayerIndexItem[]> {
  return runCatalogCache(
    'getCachedDailyPrayersIndex failed',
    ['catalog:daily-prayers-index'],
    [CATALOG_TAGS.prayers],
    fallbackClient,
    [],
    async (client) => {
      const { data, error } = await client
        .from('daily_prayers')
        .select('id, slug, title, category, kind, note, sort_order')
        .eq('status', 'published')
        .order('sort_order', { ascending: true })
        .order('slug', { ascending: true });

      if (error) {
        throw new Error(`daily_prayers index query failed (${error.code || error.message})`);
      }

      return (data ?? []) as CachedDailyPrayerIndexItem[];
    },
  );
}

export async function getCachedSaintPrayersIndex(
  fallbackClient: SupabaseClient<Database>,
): Promise<CachedSaintPrayerIndexItem[]> {
  return runCatalogCache(
    'getCachedSaintPrayersIndex failed',
    ['catalog:saint-prayers-index'],
    [CATALOG_TAGS.saints, CATALOG_TAGS.prayers],
    fallbackClient,
    [],
    async (client) => {
      const allRows: CachedSaintPrayerIndexItem[] = [];
      let from = 0;

      while (true) {
        const to = from + SAINT_PRAYERS_PAGE_SIZE - 1;
        const { data, error } = await client
          .from('saint_prayers')
          .select('id, saint_id, slug, title, kind, note, sort_order, saints!inner(status)')
          .eq('saints.status', 'published')
          .order('sort_order', { ascending: true })
          .order('slug', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to);

        if (error) {
          throw new Error(`saint_prayers index query failed (${error.code || error.message})`);
        }

        const batch = (data ?? []) as unknown as JoinedSaintPrayerRow[];
        for (const row of batch) {
          if (!isJoinedSaintPublished(row.saints)) {
            continue;
          }
          allRows.push({
            id: row.id,
            saint_id: row.saint_id,
            slug: row.slug,
            title: row.title,
            kind: row.kind,
            note: row.note,
            sort_order: row.sort_order,
          });
        }

        if (batch.length < SAINT_PRAYERS_PAGE_SIZE) {
          break;
        }

        from += SAINT_PRAYERS_PAGE_SIZE;
      }

      return allRows;
    },
  );
}

export async function getCachedSaintNovenasIndex(
  fallbackClient: SupabaseClient<Database>,
): Promise<CachedSaintNovenaIndexItem[]> {
  return runCatalogCache(
    'getCachedSaintNovenasIndex failed',
    ['catalog:saint-novenas-index'],
    [CATALOG_TAGS.saints, CATALOG_TAGS.novenas],
    fallbackClient,
    [],
    async (client) => {
      const { data, error } = await client
        .from('saint_novenas')
        .select('id, saint_id, title, when_prayed, saints!inner(status)')
        .eq('saints.status', 'published');

      if (error) {
        throw new Error(`saint_novenas index query failed (${error.code || error.message})`);
      }

      const rows: CachedSaintNovenaIndexItem[] = [];
      for (const row of (data ?? []) as unknown as JoinedSaintNovenaRow[]) {
        if (!isJoinedSaintPublished(row.saints)) {
          continue;
        }
        rows.push({
          id: row.id,
          saint_id: row.saint_id,
          title: row.title,
          when_prayed: row.when_prayed,
        });
      }

      return rows;
    },
  );
}

export async function getCachedStandaloneNovenasIndex(
  fallbackClient: SupabaseClient<Database>,
): Promise<CachedStandaloneNovenaIndexItem[]> {
  return runCatalogCache(
    'getCachedStandaloneNovenasIndex failed',
    ['catalog:standalone-novenas-index'],
    [CATALOG_TAGS.novenas],
    fallbackClient,
    [],
    async (client) => {
      const { data, error } = await client
        .from('standalone_novenas')
        .select('id, slug, title, subtitle, when_prayed, sort_order')
        .eq('status', 'published')
        .order('sort_order', { ascending: true })
        .order('slug', { ascending: true });

      if (error) {
        throw new Error(`standalone_novenas index query failed (${error.code || error.message})`);
      }

      return (data ?? []) as CachedStandaloneNovenaIndexItem[];
    },
  );
}

export async function getCachedSaintDetail(
  fallbackClient: SupabaseClient<Database>,
  slug: string,
): Promise<CachedSaintDetail | null> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug || !SLUG_PATTERN.test(trimmedSlug)) {
    return null;
  }

  return runCatalogCache(
    'getCachedSaintDetail failed',
    [`catalog:saint:${trimmedSlug}`],
    [CATALOG_TAGS.saints, saintDetailTag(trimmedSlug)],
    fallbackClient,
    null,
    async (client) => {
      const { data: saint, error: saintError } = await client
        .from('saints')
        .select(
          'id, slug, name, subtitle, feast_month, feast_day, rank, lived, patron_of, honours, teaser, background, life, message_quote, message_source, message_text, portrait_path, portrait_alt, portrait_credit, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary, source_url',
        )
        .eq('slug', trimmedSlug)
        .eq('status', 'published')
        .maybeSingle();

      if (saintError) {
        throw new Error(`saint detail query failed (${saintError.code || saintError.message})`);
      }

      if (!saint) {
        return null;
      }

      const [prayersResult, novenaResult] = await Promise.all([
        client
          .from('saint_prayers')
          .select('id, slug, title, kind, note, sort_order')
          .eq('saint_id', saint.id)
          .order('sort_order', { ascending: true })
          .order('slug', { ascending: true }),
        client
          .from('saint_novenas')
          .select('id, title, when_prayed')
          .eq('saint_id', saint.id)
          .maybeSingle(),
      ]);

      if (prayersResult.error) {
        throw new Error(
          `saint detail prayers query failed (${prayersResult.error.code || prayersResult.error.message})`,
        );
      }

      if (novenaResult.error) {
        throw new Error(
          `saint detail novena query failed (${novenaResult.error.code || novenaResult.error.message})`,
        );
      }

      return {
        saint: saint as CachedSaintDetailRecord,
        prayers: (prayersResult.data ?? []) as CachedSaintPrayerSummary[],
        novena: (novenaResult.data ?? null) as CachedSaintNovenaSummary | null,
      };
    },
  );
}

export async function getCachedDailyPrayerDetail(
  fallbackClient: SupabaseClient<Database>,
  slug: string,
): Promise<CachedDailyPrayerDetail | null> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug || !SLUG_PATTERN.test(trimmedSlug)) {
    return null;
  }

  return runCatalogCache(
    'getCachedDailyPrayerDetail failed',
    [`catalog:daily-prayer:${trimmedSlug}`],
    [CATALOG_TAGS.prayers, dailyPrayerDetailTag(trimmedSlug)],
    fallbackClient,
    null,
    async (client) => {
      const { data, error } = await client
        .from('daily_prayers')
        .select('id, slug, title, category, kind, note, text')
        .eq('slug', trimmedSlug)
        .eq('status', 'published')
        .maybeSingle();

      if (error) {
        throw new Error(`daily_prayer detail query failed (${error.code || error.message})`);
      }

      return (data ?? null) as CachedDailyPrayerDetail | null;
    },
  );
}

export async function getCachedSaintPrayerDetail(
  fallbackClient: SupabaseClient<Database>,
  saintSlug: string,
  prayerSlug: string,
): Promise<CachedSaintPrayerDetail | null> {
  const trimmedSaintSlug = saintSlug.trim();
  const trimmedPrayerSlug = prayerSlug.trim();
  if (
    !trimmedSaintSlug ||
    !trimmedPrayerSlug ||
    !SLUG_PATTERN.test(trimmedSaintSlug) ||
    !SLUG_PATTERN.test(trimmedPrayerSlug)
  ) {
    return null;
  }

  return runCatalogCache(
    'getCachedSaintPrayerDetail failed',
    [`catalog:saint-prayer:${trimmedSaintSlug}:${trimmedPrayerSlug}`],
    [CATALOG_TAGS.saints, saintDetailTag(trimmedSaintSlug), CATALOG_TAGS.prayers],
    fallbackClient,
    null,
    async (client) => {
      const { data: saint, error: saintError } = await client
        .from('saints')
        .select('id, slug, name')
        .eq('slug', trimmedSaintSlug)
        .eq('status', 'published')
        .maybeSingle();

      if (saintError) {
        throw new Error(
          `saint_prayer saint query failed (${saintError.code || saintError.message})`,
        );
      }

      if (!saint) {
        return null;
      }

      const [prayerResult, novenaResult] = await Promise.all([
        client
          .from('saint_prayers')
          .select('id, saint_id, slug, title, kind, note, text')
          .eq('saint_id', saint.id)
          .eq('slug', trimmedPrayerSlug)
          .maybeSingle(),
        client
          .from('saint_novenas')
          .select('id')
          .eq('saint_id', saint.id)
          .maybeSingle(),
      ]);

      if (prayerResult.error) {
        throw new Error(
          `saint_prayer detail query failed (${prayerResult.error.code || prayerResult.error.message})`,
        );
      }

      if (!prayerResult.data) {
        return null;
      }

      if (novenaResult.error) {
        throw new Error(
          `saint_prayer novena check failed (${novenaResult.error.code || novenaResult.error.message})`,
        );
      }

      return {
        saint,
        prayer: prayerResult.data as CachedSaintPrayerDetail['prayer'],
        hasNovena: Boolean(novenaResult.data),
      };
    },
  );
}

export async function getCachedSaintNovenaDetail(
  fallbackClient: SupabaseClient<Database>,
  slug: string,
): Promise<CachedSaintNovenaDetail | null> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug || !SLUG_PATTERN.test(trimmedSlug)) {
    return null;
  }

  return runCatalogCache(
    'getCachedSaintNovenaDetail failed',
    [`catalog:saint-novena:${trimmedSlug}`],
    [CATALOG_TAGS.saints, saintDetailTag(trimmedSlug), CATALOG_TAGS.novenas],
    fallbackClient,
    null,
    async (client) => {
      const { data: saint, error: saintError } = await client
        .from('saints')
        .select('id, slug, name, subtitle, feast_month, feast_day')
        .eq('slug', trimmedSlug)
        .eq('status', 'published')
        .maybeSingle();

      if (saintError) {
        throw new Error(
          `saint_novena saint query failed (${saintError.code || saintError.message})`,
        );
      }

      if (!saint) {
        return null;
      }

      const { data: novena, error: novenaError } = await client
        .from('saint_novenas')
        .select('id, title, when_prayed, opening, closing, invocation, days')
        .eq('saint_id', saint.id)
        .maybeSingle();

      if (novenaError) {
        throw new Error(
          `saint_novena detail query failed (${novenaError.code || novenaError.message})`,
        );
      }

      if (!novena) {
        return null;
      }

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
      };
    },
  );
}

export async function getCachedStandaloneNovenaDetail(
  fallbackClient: SupabaseClient<Database>,
  slug: string,
): Promise<CachedStandaloneNovenaDetail | null> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug || !SLUG_PATTERN.test(trimmedSlug)) {
    return null;
  }

  return runCatalogCache(
    'getCachedStandaloneNovenaDetail failed',
    [`catalog:standalone-novena:${trimmedSlug}`],
    [CATALOG_TAGS.novenas, standaloneNovenaDetailTag(trimmedSlug)],
    fallbackClient,
    null,
    async (client) => {
      const { data: novena, error } = await client
        .from('standalone_novenas')
        .select('id, slug, title, subtitle, when_prayed, opening, closing, invocation, days')
        .eq('slug', trimmedSlug)
        .eq('status', 'published')
        .maybeSingle();

      if (error) {
        throw new Error(
          `standalone_novena detail query failed (${error.code || error.message})`,
        );
      }

      if (!novena) {
        return null;
      }

      return {
        id: novena.id,
        slug: novena.slug,
        title: novena.title,
        subtitle: novena.subtitle,
        when_prayed: novena.when_prayed,
        opening: Array.isArray(novena.opening) ? novena.opening : [],
        closing: Array.isArray(novena.closing) ? novena.closing : [],
        invocation: novena.invocation,
        days: normalizeNovenaDays(novena.days),
      };
    },
  );
}
