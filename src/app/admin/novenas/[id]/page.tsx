import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { StandaloneNovenaForm } from '@/components/admin/StandaloneNovenaForm';
import { requireAdmin } from '@/lib/auth/guards';
import { loadAdminStandaloneNovenaById } from '@/lib/saints/admin-queries';

export const dynamic = 'force-dynamic';

const NovenaIdParamSchema = z.string().uuid();

interface AdminEditNovenaPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditNovenaPage({ params }: AdminEditNovenaPageProps) {
  const [{ id }, { supabase }] = await Promise.all([params, requireAdmin()]);

  const parsedId = NovenaIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const novena = await loadAdminStandaloneNovenaById(supabase, parsedId.data);
  if (!novena) {
    notFound();
  }

  return (
    <main className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="eyebrow">General Devotion Novenas</p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            {novena.title}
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

      <StandaloneNovenaForm key={novena.id} mode="edit" initialNovena={novena} />
    </main>
  );
}
