import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/guards';
import type {
  OfflineDailyPrayerRecord,
  OfflineNovenaProgressRecord,
  OfflinePackPayload,
  OfflineSaintNovenaRecord,
  OfflineSaintPrayerRecord,
  OfflineSaintRecord,
} from '@/lib/offline/idb';
import type { NovenaDayEntry } from '@/lib/supabase/database.types';

export const dynamic = 'force-dynamic';

const GATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Saintly-Auth': 'gate',
} as const;

const AUTH_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Saintly-Auth': 'authenticated',
} as const;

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

export async function GET() {
  const { supabase, user } = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401, headers: GATE_HEADERS },
    );
  }

  const [
    saintsResult,
    dailyPrayersResult,
    saintPrayersResult,
    saintNovenasResult,
    favouritesResult,
    novenaProgressResult,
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
    supabase
      .from('saint_prayers')
      .select('id, saint_id, slug, title, kind, note, text, sort_order, saints!inner(status)')
      .eq('saints.status', 'published')
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('saint_novenas')
      .select('id, saint_id, title, when_prayed, opening, closing, invocation, days, saints!inner(status)')
      .eq('saints.status', 'published'),
    supabase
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
  ]);

  const queryErrors = [
    saintsResult.error,
    dailyPrayersResult.error,
    saintPrayersResult.error,
    saintNovenasResult.error,
    favouritesResult.error,
    novenaProgressResult.error,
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

  const payload: OfflinePackPayload = {
    version: 1,
    userId: user.id,
    syncedAt: new Date().toISOString(),
    saints,
    dailyPrayers,
    saintPrayers,
    saintNovenas,
    favouriteSaintIds,
    novenaProgress,
  };

  return NextResponse.json(payload, { status: 200, headers: AUTH_HEADERS });
}
