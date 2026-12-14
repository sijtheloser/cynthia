import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/guards';
import type {
  OfflineDailyPrayerRecord,
  OfflineNovenaProgressRecord,
  OfflinePackPayload,
  OfflineSaintNovenaRecord,
  OfflineSaintPrayerRecord,
  OfflineSaintRecord,
  OfflineStandaloneNovenaProgressRecord,
  OfflineStandaloneNovenaRecord,
} from '@/lib/offline/idb';
import type { Database, NovenaDayEntry } from '@/lib/supabase/database.types';

export const dynamic = 'force-dynamic';

const PACK_VERSION = 1;
const SAINT_PRAYERS_PAGE_SIZE = 1000;

const GATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Saintly-Auth': 'gate',
} as const;

const AUTH_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Saintly-Auth': 'authenticated',
} as const;

type CatalogVersionRow = Database['public']['Functions']['get_catalog_version']['Returns'][number];

interface RawSaintPrayerRow {
  id: string;
  saint_id: string;
  slug: string;
  title: string;
  kind: string;
  note: string | null;
  text: string[];
  sort_order: number;
}

interface NovenaProgressVersionRow {
  saint_id: string;
  updated_at: string;
}

interface StandaloneNovenaProgressVersionRow {
  novena_id: string;
  updated_at: string;
}

interface FallbackCatalogSignature {
  saints: string[];
  dailyPrayers: string[];
  saintPrayers: string[];
  saintNovenas: string[];
  standaloneNovenas: string[];
}

function normalizeNovenaDays(raw: readonly NovenaDayEntry[] | null | undefined): NovenaDayEntry[] {
  return Array.from({ length: 9 }, (_, index) => {
    const entry = raw?.[index];
    return {
      theme:
        typeof entry?.theme === 'string' && entry.theme.trim()
          ? entry.theme.trim()
          : `Day ${index + 1}`,
      text: typeof entry?.text === 'string' ? entry.text : '',
    };
  });
}

function normalizeEtagToken(token: string): string {
  const trimmed = token.trim();
  return trimmed.startsWith('W/') ? trimmed.slice(2).trim() : trimmed;
}

function matchesIfNoneMatch(headerValue: string | null | undefined, currentEtag: string): boolean {
  if (!headerValue) return false;
  const trimmed = headerValue.trim();
  if (!trimmed) return false;
  if (trimmed === '*') return true;

  const normalizedCurrent = normalizeEtagToken(currentEtag);
  return trimmed
    .split(',')
    .map((part) => normalizeEtagToken(part))
    .some((candidate) => candidate === '*' || candidate === normalizedCurrent);
}

function computeOfflinePackEtag(params: {
  userId: string;
  catalogVersion: CatalogVersionRow | null;
  fallbackCatalog?: FallbackCatalogSignature;
  favouriteSaintIds: readonly string[];
  novenaProgress: readonly NovenaProgressVersionRow[];
  standaloneNovenaProgress: readonly StandaloneNovenaProgressVersionRow[];
}): string {
  const catalogPart = params.catalogVersion
    ? {
        saints_count: params.catalogVersion.saints_count ?? 0,
        saints_max_updated_at: params.catalogVersion.saints_max_updated_at ?? null,
        daily_prayers_count: params.catalogVersion.daily_prayers_count ?? 0,
        daily_prayers_max_updated_at: params.catalogVersion.daily_prayers_max_updated_at ?? null,
        saint_prayers_count: params.catalogVersion.saint_prayers_count ?? 0,
        saint_prayers_max_updated_at: params.catalogVersion.saint_prayers_max_updated_at ?? null,
        saint_novenas_count: params.catalogVersion.saint_novenas_count ?? 0,
        saint_novenas_max_updated_at: params.catalogVersion.saint_novenas_max_updated_at ?? null,
        standalone_novenas_count: params.catalogVersion.standalone_novenas_count ?? 0,
        standalone_novenas_max_updated_at:
          params.catalogVersion.standalone_novenas_max_updated_at ?? null,
        latest_updated_at: params.catalogVersion.latest_updated_at ?? null,
      }
    : {
        fallback: true,
        ...(params.fallbackCatalog ?? {
          saints: [],
          dailyPrayers: [],
          saintPrayers: [],
          saintNovenas: [],
          standaloneNovenas: [],
        }),
      };

  const canonical = JSON.stringify({
    version: PACK_VERSION,
    userId: params.userId,
    catalog: catalogPart,
    favourites: [...params.favouriteSaintIds].sort(),
    novenaProgress: params.novenaProgress
      .map((row) => `${row.saint_id}:${row.updated_at}`)
      .sort(),
    standaloneNovenaProgress: params.standaloneNovenaProgress
      .map((row) => `${row.novena_id}:${row.updated_at}`)
      .sort(),
  });

  const digest = createHash('sha256').update(canonical).digest('hex');
  return `"${digest}"`;
}

async function fetchAllPublishedSaintPrayers(supabase: SupabaseClient<Database>) {
  const allRows: RawSaintPrayerRow[] = [];
  let from = 0;

  while (true) {
    const to = from + SAINT_PRAYERS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('saint_prayers')
      .select('id, saint_id, slug, title, kind, note, text, sort_order, saints!inner(status)')
      .eq('saints.status', 'published')
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);

    if (error) {
      return { data: null, error };
    }

    const batch = (data ?? []) as RawSaintPrayerRow[];
    allRows.push(...batch);

    if (batch.length < SAINT_PRAYERS_PAGE_SIZE) {
      break;
    }

    from += SAINT_PRAYERS_PAGE_SIZE;
  }

  return { data: allRows, error: null };
}

export async function GET(request: Request) {
  const { supabase, user } = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401, headers: GATE_HEADERS },
    );
  }

  const ifNoneMatch = request.headers.get('if-none-match');
  const hasCatalogVersionRpc = typeof supabase.rpc === 'function';

  let catalogVersionRow: CatalogVersionRow | null = null;
  let preloadedFavourites:
    | { data: Array<{ saint_id: string }> | null; error: { code?: string } | null }
    | null = null;

  if (hasCatalogVersionRpc) {
    const [
      catalogVersionResult,
      favouritesVersionResult,
      novenaVersionResult,
      standaloneVersionResult,
    ] = await Promise.all([
      supabase.rpc('get_catalog_version'),
      supabase
        .from('user_favourites')
        .select('saint_id, saints!inner(status)')
        .eq('user_id', user.id)
        .eq('saints.status', 'published'),
      supabase
        .from('user_novena_progress')
        .select('saint_id, updated_at, saint_novenas!inner(saints!inner(status))')
        .eq('user_id', user.id)
        .eq('saint_novenas.saints.status', 'published'),
      supabase
        .from('user_standalone_novena_progress')
        .select('novena_id, updated_at, standalone_novenas!inner(status)')
        .eq('user_id', user.id)
        .eq('standalone_novenas.status', 'published'),
    ]);

    const versionQueryErrors = [
      favouritesVersionResult.error,
      novenaVersionResult.error,
      standaloneVersionResult.error,
    ].filter(Boolean);

    if (versionQueryErrors.length > 0) {
      console.error(
        'GET /api/offline-pack version query failed',
        versionQueryErrors.map((err) => err?.code).join(','),
      );
      return NextResponse.json(
        { error: 'Could not prepare offline reading pack.' },
        { status: 500, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }

    preloadedFavourites = {
      data: (favouritesVersionResult.data ?? []) as Array<{ saint_id: string }>,
      error: null,
    };

    if (!catalogVersionResult.error) {
      const rawData = catalogVersionResult.data as
        | CatalogVersionRow[]
        | CatalogVersionRow
        | null
        | undefined;
      catalogVersionRow = Array.isArray(rawData) ? (rawData[0] ?? null) : (rawData ?? null);
    }

    if (catalogVersionRow) {
      const favouriteIds = (favouritesVersionResult.data ?? []).map((row) => row.saint_id);
      const novenaVersionRows = (novenaVersionResult.data ?? []) as NovenaProgressVersionRow[];
      const standaloneVersionRows = (standaloneVersionResult.data ??
        []) as StandaloneNovenaProgressVersionRow[];

      const etag = computeOfflinePackEtag({
        userId: user.id,
        catalogVersion: catalogVersionRow,
        favouriteSaintIds: favouriteIds,
        novenaProgress: novenaVersionRows,
        standaloneNovenaProgress: standaloneVersionRows,
      });

      if (matchesIfNoneMatch(ifNoneMatch, etag)) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            ...AUTH_HEADERS,
            ETag: etag,
            Vary: 'Cookie',
          },
        });
      }
    }
  }

  const [
    saintsResult,
    dailyPrayersResult,
    saintPrayersResult,
    saintNovenasResult,
    standaloneNovenasResult,
    favouritesResult,
    novenaProgressResult,
    standaloneNovenaProgressResult,
  ] = await Promise.all([
    supabase
      .from('saints')
      .select(
        'id, slug, name, subtitle, feast_month, feast_day, rank, lived, patron_of, honours, teaser, background, life, message_quote, message_source, message_text, portrait_path, portrait_alt, portrait_credit, portrait_pos_x, portrait_pos_y, tint_primary, tint_secondary, source_url',
      )
      .eq('status', 'published')
      .order('feast_month', { ascending: true })
      .order('feast_day', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('daily_prayers')
      .select('id, slug, title, category, kind, note, text, sort_order')
      .eq('status', 'published')
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true }),
    fetchAllPublishedSaintPrayers(supabase),
    supabase
      .from('saint_novenas')
      .select('id, saint_id, title, when_prayed, opening, closing, invocation, days, saints!inner(status)')
      .eq('saints.status', 'published'),
    supabase
      .from('standalone_novenas')
      .select('id, slug, title, subtitle, when_prayed, opening, closing, invocation, days, sort_order')
      .eq('status', 'published')
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true }),
    preloadedFavourites
      ? Promise.resolve(preloadedFavourites)
      : supabase
          .from('user_favourites')
          .select('saint_id, saints!inner(status)')
          .eq('user_id', user.id)
          .eq('saints.status', 'published'),
    supabase
      .from('user_novena_progress')
      .select(
        'saint_id, completed_days, intention, completed_at, updated_at, saint_novenas!inner(saints!inner(status))',
      )
      .eq('user_id', user.id)
      .eq('saint_novenas.saints.status', 'published'),
    supabase
      .from('user_standalone_novena_progress')
      .select(
        'novena_id, completed_days, intention, completed_at, updated_at, standalone_novenas!inner(status)',
      )
      .eq('user_id', user.id)
      .eq('standalone_novenas.status', 'published'),
  ]);

  const queryErrors = [
    saintsResult.error,
    dailyPrayersResult.error,
    saintPrayersResult.error,
    saintNovenasResult.error,
    standaloneNovenasResult.error,
    favouritesResult.error,
    novenaProgressResult.error,
    standaloneNovenaProgressResult.error,
  ].filter(Boolean);

  if (queryErrors.length > 0) {
    console.error(
      'GET /api/offline-pack query failed',
      queryErrors.map((err) => err?.code).join(','),
    );
    return NextResponse.json(
      { error: 'Could not prepare offline reading pack.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const saints = (saintsResult.data ?? []) as OfflineSaintRecord[];
  const dailyPrayers = (dailyPrayersResult.data ?? []) as OfflineDailyPrayerRecord[];
  const saintPrayers: OfflineSaintPrayerRecord[] = (saintPrayersResult.data ?? []).map((row) => ({
    id: row.id,
    saint_id: row.saint_id,
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    note: row.note,
    text: Array.isArray(row.text) ? row.text : [],
    sort_order: row.sort_order,
  }));
  const saintNovenas: OfflineSaintNovenaRecord[] = (saintNovenasResult.data ?? []).map((row) => ({
    id: row.id,
    saint_id: row.saint_id,
    title: row.title,
    when_prayed: row.when_prayed,
    opening: Array.isArray(row.opening) ? row.opening : [],
    closing: Array.isArray(row.closing) ? row.closing : [],
    invocation: row.invocation,
    days: normalizeNovenaDays(row.days),
  }));
  const standaloneNovenas: OfflineStandaloneNovenaRecord[] = (
    standaloneNovenasResult.data ?? []
  ).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    when_prayed: row.when_prayed,
    opening: Array.isArray(row.opening) ? row.opening : [],
    closing: Array.isArray(row.closing) ? row.closing : [],
    invocation: row.invocation,
    days: normalizeNovenaDays(row.days),
    sort_order: row.sort_order,
  }));
  const favouriteSaintIds = (favouritesResult.data ?? []).map((row) => row.saint_id);
  const novenaProgress: OfflineNovenaProgressRecord[] = (novenaProgressResult.data ?? []).map(
    (row) => ({
      saint_id: row.saint_id,
      completed_days: Array.from({ length: 9 }, (_, index) => Boolean(row.completed_days?.[index])),
      intention: row.intention,
      completed_at: row.completed_at,
      updated_at: row.updated_at,
    }),
  );
  const standaloneNovenaProgress: OfflineStandaloneNovenaProgressRecord[] = (
    standaloneNovenaProgressResult.data ?? []
  ).map((row) => ({
    novena_id: row.novena_id,
    completed_days: Array.from({ length: 9 }, (_, index) => Boolean(row.completed_days?.[index])),
    intention: row.intention,
    completed_at: row.completed_at,
    updated_at: row.updated_at,
  }));

  const etag = computeOfflinePackEtag({
    userId: user.id,
    catalogVersion: catalogVersionRow,
    fallbackCatalog: catalogVersionRow
      ? undefined
      : {
          saints: saints.map((row) => row.id),
          dailyPrayers: dailyPrayers.map((row) => row.id),
          saintPrayers: saintPrayers.map((row) => row.id),
          saintNovenas: saintNovenas.map((row) => row.id),
          standaloneNovenas: standaloneNovenas.map((row) => row.id),
        },
    favouriteSaintIds,
    novenaProgress,
    standaloneNovenaProgress,
  });

  const payload: OfflinePackPayload = {
    version: PACK_VERSION,
    userId: user.id,
    syncedAt: new Date().toISOString(),
    saints,
    dailyPrayers,
    saintPrayers,
    saintNovenas,
    standaloneNovenas,
    favouriteSaintIds,
    novenaProgress,
    standaloneNovenaProgress,
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      ...AUTH_HEADERS,
      ETag: etag,
      Vary: 'Cookie',
    },
  });
}
