import Link from 'next/link';
import { StandaloneNovenaForm } from '@/components/admin/StandaloneNovenaForm';
import { requireAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export default async function AdminNewNovenaPage() {
  await requireAdmin();

  return (
    <main className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="eyebrow">General Devotion Novenas</p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            New Standalone Novena
          </h1>
        </div>

        <Link
          href="/admin/novenas"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--line)',
            color: 'var(--action-outline)',
          }}
        >
          Back to Novenas
        </Link>
      </div>

      <StandaloneNovenaForm mode="create" />
    </main>
  );
}
