import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import {
  SaintForm,
  type InitialSaintEditorData,
} from '@/components/admin/SaintForm';
import { requireAdmin } from '@/lib/auth/guards';
import type { SaintNovenaInput, SaintPrayerInput } from '@/lib/saints/schemas';

export const dynamic = 'force-dynamic';

const SaintIdParamSchema = z.string().uuid();

interface EditSaintPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditSaintPage({ params }: EditSaintPageProps) {
  const [{ id }, { supabase }] = await Promise.all([params, requireAdmin()]);
  const parsedId = SaintIdParamSchema.safeParse(id);

  if (!parsedId.success) {
    notFound();
  }

  const saintId = parsedId.data;

  const [saintResult, prayersResult, novenaResult] = await Promise.all([
    supabase.from('saints').select('*').eq('id', saintId).maybeSingle(),
    supabase
      .from('saint_prayers')
      .select('slug, title, kind, note, text, sort_order')
      .eq('saint_id', saintId)
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true }),
    supabase
      .from('saint_novenas')
      .select('title, when_prayed, opening, closing, invocation, days')
      .eq('saint_id', saintId)
      .maybeSingle(),
  ]);

  if (saintResult.error) {
    console.error('EditSaintPage saint lookup failed', saintResult.error.code);
    notFound();
  }

  const saintRow = saintResult.data;
  if (!saintRow) {
    notFound();
  }

  if (prayersResult.error) {
    console.error('EditSaintPage prayers lookup failed', prayersResult.error.code);
  }
  if (novenaResult.error) {
    console.error('EditSaintPage novena lookup failed', novenaResult.error.code);
  }

  const prayers: SaintPrayerInput[] = (prayersResult.data ?? []).map((row) => ({
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    note: row.note,
    text: row.text,
  }));

  const novenaRow = novenaResult.data;
  const novena: SaintNovenaInput | null = novenaRow
    ? {
        title: novenaRow.title,
        whenPrayed: novenaRow.when_prayed,
        opening: novenaRow.opening,
        closing: novenaRow.closing,
        invocation: novenaRow.invocation,
        days: Array.from({ length: 9 }, (_, index) => ({
          theme: novenaRow.days[index]?.theme ?? '',
          text: novenaRow.days[index]?.text ?? '',
        })),
      }
    : null;

  const initialSaint: InitialSaintEditorData = {
    id: saintRow.id,
    slug: saintRow.slug,
    status: saintRow.status,
    publishedAt: saintRow.published_at,
    name: saintRow.name,
    subtitle: saintRow.subtitle,
    feastMonth: saintRow.feast_month,
    feastDay: saintRow.feast_day,
    rank: saintRow.rank,
    lived: saintRow.lived,
    patronOf: saintRow.patron_of,
    honours: saintRow.honours,
    teaser: saintRow.teaser,
    background: saintRow.background,
    life: saintRow.life,
    messageQuote: saintRow.message_quote,
    messageSource: saintRow.message_source,
    messageText: saintRow.message_text,
    portraitPath: saintRow.portrait_path,
    portraitAlt: saintRow.portrait_alt,
    portraitCredit: saintRow.portrait_credit,
    portraitPosX: saintRow.portrait_pos_x,
    portraitPosY: saintRow.portrait_pos_y,
    tintPrimary: saintRow.tint_primary,
    tintSecondary: saintRow.tint_secondary,
    sourceUrl: saintRow.source_url,
    prayers,
    novena,
  };

  return (
    <main className="space-y-6 pb-10">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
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
            Edit {saintRow.name}
          </h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            /{saintRow.slug}
          </p>
        </div>

        {saintRow.status === 'published' ? (
          <Link
            href={`/saints/${saintRow.slug}`}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--action-outline)',
            }}
          >
            View in Reader
          </Link>
        ) : null}
      </section>

      <SaintForm mode="edit" initialSaint={initialSaint} />
    </main>
  );
}
