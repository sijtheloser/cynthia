import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/guards';
import { loadAdminStandaloneNovenasList } from '@/lib/saints/admin-queries';

export const dynamic = 'force-dynamic';

export default async function AdminNovenasPage() {
  const { supabase } = await requireAdmin();
  const { novenas, hasError } = await loadAdminStandaloneNovenasList(supabase);

  const publishedCount = novenas.filter((item) => item.status === 'published').length;
  const draftCount = novenas.length - publishedCount;

  return (
    <main className="space-y-6 pb-10">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="eyebrow">General Devotion Novenas</p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            Standalone Novenas
          </h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Manage nine-day Catholic devotion novenas not tied to a single saint&apos;s feast day.
          </p>
        </div>

        <Link
          href="/admin/novenas/new"
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
          style={{
            background: 'var(--action)',
            color: 'var(--action-ink)',
          }}
        >
          + Add Novena
        </Link>
      </section>

      <section aria-label="Novena counts" className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="card-surface p-4 space-y-1">
          <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Published Novenas
          </p>
          <p className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {publishedCount}
          </p>
        </div>

        <div
          className="card-surface p-4 space-y-1"
          style={{
            background: draftCount > 0 ? 'var(--gold-soft)' : 'var(--surface)',
          }}
        >
          <p className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
            Draft Novenas
          </p>
          <p className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {draftCount}
          </p>
        </div>
      </section>

      {hasError ? (
        <div
          role="alert"
          className="rounded-2xl border px-4 py-3 text-sm font-medium"
          style={{
            background: 'var(--gold-soft)',
            borderColor: 'var(--gold-ui)',
            color: 'var(--ink)',
          }}
        >
          Could not load the standalone novenas list right now. Please refresh and try again.
        </div>
      ) : null}

      {novenas.length === 0 ? (
        <section className="card-surface p-6 text-center space-y-3">
          <p className="eyebrow">Standalone Novenas</p>
          <h2 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
            No standalone novenas yet
          </h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Add general Catholic devotion novenas such as the Sacred Heart of Jesus, Holy Spirit, or
            Divine Mercy for your family library.
          </p>
          <div className="pt-1">
            <Link
              href="/admin/novenas/new"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--action)',
                color: 'var(--action-ink)',
              }}
            >
              + Add Novena
            </Link>
          </div>
        </section>
      ) : (
        <ul className="space-y-3">
          {novenas.map((novena) => {
            const isDraft = novena.status === 'draft';
            return (
              <li
                key={novena.id}
                className="card-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{
                        background: isDraft ? 'var(--gold-soft)' : 'var(--surface-2)',
                        color: isDraft ? 'var(--gold-ink)' : 'var(--ink)',
                      }}
                    >
                      {isDraft ? 'Draft' : 'Published'}
                    </span>
                    <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                      Order {novena.sort_order} · /prayers/novenas/{novena.slug}
                    </span>
                  </div>

                  <h2
                    className="font-serif-display truncate text-xl font-semibold leading-snug"
                    style={{ color: 'var(--ink)' }}
                  >
                    {novena.title}
                  </h2>

                  {novena.subtitle?.trim() ? (
                    <p className="truncate text-sm" style={{ color: 'var(--ink-soft)' }}>
                      {novena.subtitle.trim()}
                    </p>
                  ) : null}

                  {novena.when_prayed?.trim() ? (
                    <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                      {novena.when_prayed.trim()}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {!isDraft ? (
                    <Link
                      href={`/prayers/novenas/${novena.slug}`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
                      style={{
                        background: 'var(--surface)',
                        borderColor: 'var(--line)',
                        color: 'var(--action-outline)',
                      }}
                    >
                      View
                    </Link>
                  ) : null}

                  <Link
                    href={`/admin/novenas/${novena.id}`}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
                    style={{
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }}
                  >
                    Edit
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
