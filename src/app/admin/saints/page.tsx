import Link from 'next/link';
import {
  AdminSaintsListClient,
  type AdminSaintListItem,
} from '@/components/admin/AdminSaintsListClient';
import { requireAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export default async function AdminSaintsPage() {
  const { supabase } = await requireAdmin();

  const [saintsResult, prayersResult, novenasResult] = await Promise.all([
    supabase
      .from('saints')
      .select(
        'id, slug, name, subtitle, feast_month, feast_day, rank, patron_of, status, published_at, portrait_path, portrait_pos_x, portrait_pos_y, portrait_has_thumb, tint_primary, tint_secondary, updated_at',
      )
      .order('feast_month', { ascending: true })
      .order('feast_day', { ascending: true })
      .order('slug', { ascending: true }),
    supabase.from('saint_prayers').select('saint_id'),
    supabase.from('saint_novenas').select('saint_id'),
  ]);

  if (saintsResult.error) {
    console.error('AdminSaintsPage saints query failed', saintsResult.error.code);
  }
  if (prayersResult.error) {
    console.error('AdminSaintsPage saint_prayers query failed', prayersResult.error.code);
  }
  if (novenasResult.error) {
    console.error('AdminSaintsPage saint_novenas query failed', novenasResult.error.code);
  }

  const prayerCounts = new Map<string, number>();
  for (const row of prayersResult.data ?? []) {
    prayerCounts.set(row.saint_id, (prayerCounts.get(row.saint_id) ?? 0) + 1);
  }

  const novenaSaintIds = new Set<string>(
    (novenasResult.data ?? []).map((row) => row.saint_id),
  );

  const items: AdminSaintListItem[] = (saintsResult.data ?? []).map((saint) => ({
    ...saint,
    prayerCount: prayerCounts.get(saint.id) ?? 0,
    hasNovena: novenaSaintIds.has(saint.id),
  }));

  return (
    <main className="space-y-6 pb-8">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="eyebrow">Catalog Management</p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            Saints
          </h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Manage saint biographies, portrait framing, prayers, and nine-day novenas.
          </p>
        </div>

        <Link
          href="/admin/saints/new"
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
          style={{
            background: 'var(--action)',
            color: 'var(--action-ink)',
          }}
        >
          + Add Saint
        </Link>
      </section>

      <AdminSaintsListClient saints={items} />
    </main>
  );
}
