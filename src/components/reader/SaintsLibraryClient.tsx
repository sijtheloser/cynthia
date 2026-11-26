'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import { formatFeastLabel, getSaintTeaser } from '@/lib/saints/format';
import {
  derivePatronageTags,
  filterSaintsCatalog,
  formatCountdownLabel,
  type SaintLibraryItem,
} from '@/lib/saints/queries';
import { daysUntilFeast, type CalendarDateParts } from '@/lib/saints/rotation';

const MONTH_OPTIONS = [
  { value: null, label: 'All' },
  { value: 1, label: 'Jan' },
  { value: 2, label: 'Feb' },
  { value: 3, label: 'Mar' },
  { value: 4, label: 'Apr' },
  { value: 5, label: 'May' },
  { value: 6, label: 'Jun' },
  { value: 7, label: 'Jul' },
  { value: 8, label: 'Aug' },
  { value: 9, label: 'Sep' },
  { value: 10, label: 'Oct' },
  { value: 11, label: 'Nov' },
  { value: 12, label: 'Dec' },
] as const;

export interface SaintsLibraryClientProps {
  saints: SaintLibraryItem[];
  favouriteSaintIds: string[];
  activeDate: CalendarDateParts;
}

export function SaintsLibraryClient({
  saints,
  favouriteSaintIds,
  activeDate,
}: SaintsLibraryClientProps) {
  const [query, setQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedPatronage, setSelectedPatronage] = useState<string | null>(null);

  const favouriteSet = useMemo(() => new Set(favouriteSaintIds), [favouriteSaintIds]);
  const patronageTags = useMemo(() => derivePatronageTags(saints), [saints]);

  const filteredSaints = useMemo(
    () =>
      filterSaintsCatalog(saints, {
        query,
        month: selectedMonth,
        patronage: selectedPatronage,
      }),
    [saints, query, selectedMonth, selectedPatronage],
  );

  const hasActiveFilters = Boolean(query.trim() || selectedMonth !== null || selectedPatronage !== null);

  function clearAllFilters() {
    setQuery('');
    setSelectedMonth(null);
    setSelectedPatronage(null);
  }

  return (
    <main className="px-5 pt-5 pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))] space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="eyebrow">Explore</p>
          <h1
            className="font-serif-display text-[28px] font-medium leading-tight sm:text-3xl"
            style={{ color: 'var(--ink)' }}
          >
            Saints Library
          </h1>
          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
            {saints.length} {saints.length === 1 ? 'published saint' : 'published saints'}
          </p>
        </div>

        <Link
          href="/account"
          aria-label="Account and settings"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border transition active:scale-[0.97]"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="8.5" r="3.5" />
            <path d="M5.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
          </svg>
        </Link>
      </header>

      <section className="space-y-3" aria-label="Search and filter saints">
        <div className="relative flex items-center">
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute left-3.5 h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ color: 'var(--muted)' }}
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>

          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, feast day, or patronage..."
            aria-label="Search saints by name, feast day, or patronage"
            className="min-h-[44px] w-full rounded-2xl border py-2.5 pl-10 pr-12 text-sm outline-none transition"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          />

          {query.length > 0 ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-0.5 grid h-11 w-11 place-items-center rounded-xl transition active:scale-[0.95]"
              style={{ color: 'var(--muted)' }}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          ) : null}
        </div>

        <div
          className="flex gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Filter by feast month"
        >
          {MONTH_OPTIONS.map((option) => {
            const active = selectedMonth === option.value;
            return (
              <button
                key={option.label}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedMonth(option.value)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-4 text-xs font-semibold transition active:scale-[0.98]"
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
                        color: 'var(--ink-soft)',
                      }
                }
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {patronageTags.length > 0 ? (
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label="Filter by patronage"
          >
            <button
              type="button"
              aria-pressed={selectedPatronage === null}
              onClick={() => setSelectedPatronage(null)}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98]"
              style={
                selectedPatronage === null
                  ? {
                      background: 'var(--action)',
                      borderColor: 'var(--action)',
                      color: 'var(--action-ink)',
                    }
                  : {
                      background: 'var(--surface)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink-soft)',
                    }
              }
            >
              All patronages
            </button>

            {patronageTags.map((tag) => {
              const active = selectedPatronage === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedPatronage(active ? null : tag)}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-3.5 text-xs font-medium transition active:scale-[0.98]"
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
                          color: 'var(--ink-soft)',
                        }
                  }
                >
                  {tag}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {filteredSaints.length > 0 ? (
        <section aria-label="Saints catalog">
          <ul className="space-y-3">
            {filteredSaints.map((saint) => {
              const isSaved = favouriteSet.has(saint.id);
              const daysUntil = daysUntilFeast(
                { month: saint.feast_month, day: saint.feast_day },
                activeDate,
              );
              const feastLabel = formatFeastLabel(saint.feast_month, saint.feast_day);
              const teaserText = saint.subtitle?.trim() || getSaintTeaser(saint.teaser, saint.background, 110);

              return (
                <li key={saint.id}>
                  <Link
                    href={`/saints/${saint.slug}`}
                    className="card-surface flex min-h-[84px] items-center gap-3.5 p-3.5 transition active:scale-[0.99]"
                  >
                    <SaintPortrait
                      name={saint.name}
                      portraitPath={saint.portrait_path}
                      portraitAlt=""
                      portraitPosX={saint.portrait_pos_x}
                      portraitPosY={saint.portrait_pos_y}
                      tintPrimary={saint.tint_primary}
                      tintSecondary={saint.tint_secondary}
                      className="h-16 w-16 shrink-0 rounded-2xl"
                      monogramClassName="text-2xl"
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <h2
                            className="font-serif-display truncate text-lg font-semibold leading-snug"
                            style={{ color: 'var(--ink)' }}
                          >
                            {saint.name}
                          </h2>
                          {isSaved ? (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4 shrink-0"
                              fill="currentColor"
                              role="img"
                              aria-label="In your favourites"
                              style={{ color: 'var(--gold-ui)' }}
                            >
                              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
                            </svg>
                          ) : null}
                        </div>

                        {daysUntil === 0 ? (
                          <span
                            className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide"
                            style={{
                              background: 'var(--gold-soft)',
                              color: 'var(--gold-ink)',
                            }}
                          >
                            Today
                          </span>
                        ) : null}
                      </div>

                      {teaserText ? (
                        <p className="line-clamp-1 text-xs leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                          {teaserText}
                        </p>
                      ) : null}

                      <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                        {daysUntil === 0
                          ? `${feastLabel} · Feast day today`
                          : `${feastLabel} · ${formatCountdownLabel(daysUntil)}`}
                      </p>
                    </div>

                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ color: 'var(--muted)' }}
                      aria-hidden="true"
                    >
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <section className="card-surface p-6 text-center space-y-3" aria-label="No saints found">
          <p className="eyebrow">No matching saints</p>
          <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
            {saints.length === 0 ? 'The library is being prepared' : 'Nothing matched those filters'}
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            {saints.length === 0
              ? 'Published saints will appear here once they are ready.'
              : 'Try another name, feast date, month, or patronage.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--action)',
                color: 'var(--action-ink)',
              }}
            >
              Clear filters
            </button>
          ) : null}
        </section>
      )}
    </main>
  );
}
