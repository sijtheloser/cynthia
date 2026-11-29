import Link from 'next/link';
import { PrayerForm } from '@/components/admin/PrayerForm';
import { requireAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export default async function AdminNewPrayerPage() {
  await requireAdmin();

  return (
    <main className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="eyebrow">Daily Prayers &amp; Devotions</p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            New Daily Prayer
          </h1>
        </div>

        <Link
          href="/admin/prayers"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--line)',
            color: 'var(--action-outline)',
          }}
        >
          Back to Prayers
        </Link>
      </div>

      <PrayerForm mode="create" />
    </main>
  );
}
