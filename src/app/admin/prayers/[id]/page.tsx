import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PrayerForm } from '@/components/admin/PrayerForm';
import { requireAdmin } from '@/lib/auth/guards';
import type { AdminDailyPrayerEditorRecord } from '@/lib/saints/prayer-schemas';

export const dynamic = 'force-dynamic';

const PrayerIdParamSchema = z.string().uuid();

interface AdminEditPrayerPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditPrayerPage({ params }: AdminEditPrayerPageProps) {
  const [{ id }, { supabase }] = await Promise.all([params, requireAdmin()]);

  const parsedId = PrayerIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const { data: prayer, error } = await supabase
    .from('daily_prayers')
    .select('id, slug, title, category, kind, note, text, sort_order, status, published_at')
    .eq('id', parsedId.data)
    .maybeSingle();

  if (error) {
    console.error('AdminEditPrayerPage lookup failed', error.code);
  }
  if (!prayer) {
    notFound();
  }

  const initialPrayer: AdminDailyPrayerEditorRecord = {
    id: prayer.id,
    slug: prayer.slug,
    title: prayer.title,
    category: prayer.category,
    kind: prayer.kind,
    note: prayer.note,
    text: prayer.text,
    sort_order: prayer.sort_order,
    status: prayer.status,
    published_at: prayer.published_at,
  };

  return (
    <main className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="eyebrow">Daily Prayers &amp; Devotions</p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            {prayer.title}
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

      <PrayerForm key={initialPrayer.id} mode="edit" initialPrayer={initialPrayer} />
    </main>
  );
}
