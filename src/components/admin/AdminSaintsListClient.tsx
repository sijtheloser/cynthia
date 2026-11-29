'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import { formatFeastLabel, matchesFeastQuery } from '@/lib/saints/format';

export interface AdminSaintListItem {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  feast_month: number;
  feast_day: number;
  rank: string | null;
  patron_of: string[];
  status: 'draft' | 'published';
  published_at: string | null;
  portrait_path: string | null;
  portrait_pos_x: number;
  portrait_pos_y: number;
  tint_primary: string;
  tint_secondary: string;
  updated_at: string;
  prayerCount: number;
  hasNovena: boolean;
}

export interface AdminSaintsListClientProps {
  saints: AdminSaintListItem[];
}

type StatusFilter = 'all' | 'published' | 'draft';

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function AdminSaintsListClient({ saints }: AdminSaintsListClientProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const counts = useMemo(() => {
    let published = 0;
    let draft = 0;
    for (const saint of saints) {
      if (saint.status === 'published') {
        published += 1;
      } else {
        draft += 1;
      }
    }
    return {
      all: saints.length,
      published,
      draft,
    };
  }, [saints]);

  const filteredSaints = useMemo(() => {
    const cleanQuery = query.trim();
    const normalizedQuery = cleanQuery ? normalizeSearchText(cleanQuery) : '';

    return saints.filter((saint) => {
      if (statusFilter !== 'all' && saint.status !== statusFilter) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      if (normalizeSearchText(saint.name).includes(normalizedQuery)) {
        return true;
      }

      if (normalizeSearchText(saint.slug).includes(normalizedQuery)) {
        return true;
      }

      if (saint.subtitle && normalizeSearchText(saint.subtitle).includes(normalizedQuery)) {
        return true;
      }

      if (saint.patron_of.some((tag) => normalizeSearchText(tag).includes(normalizedQuery))) {
        return true;
      }

      return matchesFeastQuery(saint.feast_month, saint.feast_day, cleanQuery);
    });
  }, [saints, query, statusFilter]);

  const filterButtons: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'published', label: 'Published', count: counts.published },
    { key: 'draft', label: 'Draft', count: counts.draft },
  ];

  return (
    <div className="space-y-4">
      <section className="card-surface p-4 space-y-3" aria-label="Filter saints">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search saints"
              placeholder="Search name, slug, patronage, or feast date (e.g. 19 March)…"
              className="min-h-[44px] w-full rounded-2xl border px-4 py-2.5 text-sm outline-none transition"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
          </div>

          {query.trim() ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              Clear search
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Status filter" className="flex flex-wrap gap-2">
            {filterButtons.map((btn) => {
              const active = statusFilter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setStatusFilter(btn.key)}
                  aria-pressed={active}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
                  style={
                    active
                      ? {
                          background: 'var(--action)',
                          borderColor: 'var(--action)',
                          color: 'var(--action-ink)',
                        }
                      : {
                          background: 'var(--surface)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }
                  }
                >
                  <span>{btn.label}</span>
                  <span className="text-xs opacity-80">({btn.count})</span>
                </button>
              );
            })}
          </div>

          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
            Showing {filteredSaints.length} of {saints.length}
          </p>
        </div>
      </section>

      {filteredSaints.length > 0 ? (
        <ul className="space-y-3">
          {filteredSaints.map((saint) => {
            const isDraft = saint.status === 'draft';
            const feastLabel = formatFeastLabel(saint.feast_month, saint.feast_day);
            const prayerLabel =
              saint.prayerCount === 0
                ? 'No prayers'
                : saint.prayerCount === 1
                  ? '1 prayer'
                  : `${saint.prayerCount} prayers`;

            return (
              <li
                key={saint.id}
                className="card-surface p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                  <SaintPortrait
                    name={saint.name}
                    portraitPath={saint.portrait_path}
                    portraitAlt=""
                    portraitPosX={saint.portrait_pos_x}
                    portraitPosY={saint.portrait_pos_y}
                    tintPrimary={saint.tint_primary}
                    tintSecondary={saint.tint_secondary}
                    className="h-24 w-20 shrink-0 rounded-2xl border"
                    monogramClassName="text-3xl"
                  />

                  <div className="min-w-0 space-y-1.5">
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

                      <span className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
                        {saint.rank?.trim() ? `${saint.rank.trim()} · ${feastLabel}` : feastLabel}
                      </span>
                    </div>

                    <div>
                      <h2
                        className="font-serif-display truncate text-xl font-semibold leading-snug"
                        style={{ color: 'var(--ink)' }}
                      >
                        {saint.name}
                      </h2>
                      {saint.subtitle?.trim() ? (
                        <p className="truncate text-sm" style={{ color: 'var(--ink-soft)' }}>
                          {saint.subtitle.trim()}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className="rounded-full border px-2.5 py-0.5 font-medium"
                        style={{
                          background: 'var(--surface-2)',
                          borderColor: 'var(--line)',
                          color: 'var(--muted)',
                        }}
                      >
                        /{saint.slug}
                      </span>

                      <span
                        className="rounded-full border px-2.5 py-0.5 font-medium"
                        style={{
                          background: 'var(--surface)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink-soft)',
                        }}
                      >
                        {prayerLabel}
                      </span>

                      {saint.hasNovena ? (
                        <span
                          className="rounded-full px-2.5 py-0.5 font-semibold"
                          style={{
                            background: 'var(--gold-soft)',
                            color: 'var(--gold-ink)',
                          }}
                        >
                          9-Day Novena
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {!isDraft ? (
                    <Link
                      href={`/saints/${saint.slug}`}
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
                    href={`/admin/saints/${saint.id}`}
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
      ) : (
        <section className="card-surface p-8 text-center space-y-3">
          <p className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
            {saints.length === 0 ? 'No saints in your catalog yet' : 'No matching saints found'}
          </p>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            {saints.length === 0
              ? 'Add your first saint draft or published biography to get started.'
              : 'Try clearing the search query or switching the status filter.'}
          </p>
          {saints.length === 0 ? (
            <div className="pt-1">
              <Link
                href="/admin/saints/new"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold"
                style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
              >
                + Add Saint
              </Link>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
