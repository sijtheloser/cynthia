import Link from 'next/link';
import { AdminPrayersListClient } from '@/components/admin/AdminPrayersListClient';
import { requireAdmin } from '@/lib/auth/guards';
import type { AdminDailyPrayerListItem } from '@/lib/saints/prayer-schemas';

export const dynamic = 'force-dynamic';

export default async function AdminPrayersPage() {
  const { supabase } = await requireAdmin();

  const { data, error } = await supabase
    .from('daily_prayers')
    .select('id, slug, title, category, kind, note, sort_order, status, published_at, updated_at')
    .order('category', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('title', { ascending: true });

  if (error) {
    console.error('AdminPrayersPage query failed', error.code);
  }

  const prayers = (data ?? []) as AdminDailyPrayerListItem[];

  return (
    <main className="space-y-6 pb-10">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="eyebrow">Daily Prayers &amp; Devotions</p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            Prayers Catalog
          </h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Manage Morning Prayers, Evening Prayers, Catholic Devotions, and Common Prayers.
          </p>
        </div>

        <Link
          href="/admin/prayers/new"
          className="inline-flex min-h-[48px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
          style={{
            background: 'var(--action)',
            color: 'var(--action-ink)',
          }}
        >
          + Add Daily Prayer
        </Link>
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border px-4 py-3 text-sm font-medium"
          style={{
            background: 'var(--gold-soft)',
            borderColor: 'var(--gold-ui)',
            color: 'var(--ink)',
          }}
        >
          Could not load the daily prayers list right now. Please refresh and try again.
        </div>
      ) : null}

      <AdminPrayersListClient prayers={prayers} />
    </main>
  );
}
