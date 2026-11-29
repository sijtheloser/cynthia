import Link from 'next/link';
import { SaintForm } from '@/components/admin/SaintForm';
import { requireAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export default async function NewSaintPage() {
  await requireAdmin();

  return (
    <main className="space-y-6 pb-10">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/admin/saints"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold"
            style={{ color: 'var(--action-outline)' }}
          >
            <span aria-hidden="true">←</span>
            <span>Back to Saints</span>
          </Link>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            Add New Saint
          </h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Save a draft with Name and Feast Day anytime, or complete the portrait and story to publish.
          </p>
        </div>
      </section>

      <SaintForm mode="create" />
    </main>
  );
}
