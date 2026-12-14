'use client';

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { AccountAvatarLink } from '@/components/reader/AccountAvatarLink';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import {
  buildSaintSearchIndex,
  filterIndexedSaints,
  formatCountdownLabel,
} from '@/lib/saints/catalog-helpers';
import { formatFeastLabel, getSaintTeaser } from '@/lib/saints/format';
import type { ReaderProfileIdentity, SaintLibraryItem } from '@/lib/saints/queries';
import { daysUntilFeast, type CalendarDateParts } from '@/lib/saints/rotation';

const SAINTS_PAGE_SIZE = 36;
const TOP_PATRONAGES_LIMIT = 15;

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
  profileIdentity?: ReaderProfileIdentity;
}

export function SaintsLibraryClient({
  saints,
  favouriteSaintIds,
  activeDate,
  profileIdentity,
}: SaintsLibraryClientProps) {
  const [query, setQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedPatronage, setSelectedPatronage] = useState<string | null>(null);
  const [showAllPatronages, setShowAllPatronages] = useState(false);
  const [visibleCount, setVisibleCount] = useState(SAINTS_PAGE_SIZE);

  const favouriteSet = useMemo(() => new Set(favouriteSaintIds), [favouriteSaintIds]);
  const patronageTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const saint of saints) {
      for (const rawTag of saint.patron_of) {
        const trimmed = rawTag.trim();
        if (trimmed) {
          counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
  }, [saints]);

  const hasExtraPatronages = patronageTags.length > TOP_PATRONAGES_LIMIT;
  const visiblePatronageTags = useMemo(() => {
    if (showAllPatronages || !hasExtraPatronages) {
      return patronageTags;
    }
    const topTags = patronageTags.slice(0, TOP_PATRONAGES_LIMIT);
    if (
      selectedPatronage !== null &&
      !topTags.includes(selectedPatronage) &&
      patronageTags.includes(selectedPatronage)
    ) {
      return [...topTags, selectedPatronage];
    }
    return topTags;
  }, [patronageTags, showAllPatronages, hasExtraPatronages, selectedPatronage]);

  const deferredQuery = useDeferredValue(query);
  const indexedSaints = useMemo(() => buildSaintSearchIndex(saints), [saints]);

  const filteredSaints = useMemo(
    () =>
      filterIndexedSaints(indexedSaints, {
        query: deferredQuery,
        month: selectedMonth,
        patronage: selectedPatronage,
      }),
    [indexedSaints, deferredQuery, selectedMonth, selectedPatronage],
  );

  const visibleSaints = useMemo(
    () => filteredSaints.slice(0, visibleCount),
    [filteredSaints, visibleCount],
  );
  const hasMoreSaints = visibleSaints.length < filteredSaints.length;

  const hasActiveFilters = Boolean(query.trim() || selectedMonth !== null || selectedPatronage !== null);

  function handleQueryChange(nextQuery: string) {
    setQuery(nextQuery);
    setVisibleCount(SAINTS_PAGE_SIZE);
  }

  function handleMonthChange(nextMonth: number | null) {
    setSelectedMonth(nextMonth);
    setVisibleCount(SAINTS_PAGE_SIZE);
  }

  function handlePatronageChange(nextPatronage: string | null) {
    setSelectedPatronage(nextPatronage);
    setVisibleCount(SAINTS_PAGE_SIZE);
  }

  function clearAllFilters() {
    setQuery('');
    setSelectedMonth(null);
    setSelectedPatronage(null);
    setVisibleCount(SAINTS_PAGE_SIZE);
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

        <AccountAvatarLink
          firstName={profileIdentity?.firstName}
          lastName={profileIdentity?.lastName}
          displayName={profileIdentity?.displayName}
        />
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
            onChange={(event) => handleQueryChange(event.target.value)}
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
              onClick={() => handleQueryChange('')}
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
                onClick={() => handleMonthChange(option.value)}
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
          <div className="space-y-2">
            <div
              className={
                showAllPatronages
                  ? 'flex flex-wrap gap-2 pb-1'
                  : 'flex gap-2 overflow-x-auto pb-1'
              }
              role="group"
              aria-label="Filter by patronage"
            >
              <button
                type="button"
                aria-pressed={selectedPatronage === null}
                onClick={() => handlePatronageChange(null)}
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

              {visiblePatronageTags.map((tag) => {
                const active = selectedPatronage === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handlePatronageChange(active ? null : tag)}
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

              {hasExtraPatronages ? (
                <button
                  type="button"
                  aria-expanded={showAllPatronages}
                  onClick={() => setShowAllPatronages((prev) => !prev)}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98]"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: 'var(--action-outline)',
                  }}
                >
                  {showAllPatronages ? 'Show fewer patronages' : 'Show all patronages'}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {filteredSaints.length > 0 ? (
        <section aria-label="Saints catalog" className="space-y-4">
          <ul className="space-y-3">
            {visibleSaints.map((saint) => {
              const isSaved = favouriteSet.has(saint.id);
              const daysUntil = daysUntilFeast(
                { month: saint.feast_month, day: saint.feast_day },
                activeDate,
              );
              const feastLabel = formatFeastLabel(saint.feast_month, saint.feast_day);
              const teaserText = saint.subtitle?.trim() || getSaintTeaser(saint.teaser, '', 110);

              return (
                <li key={saint.id}>
                  <Link
                    href={`/saints/${saint.slug}`}
                    prefetch={false}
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
                      size="thumb"
                      portraitHasThumb={saint.portrait_has_thumb === true}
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

          {hasMoreSaints ? (
            <div className="flex flex-col items-center gap-2 pt-1">
              <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                Showing {visibleSaints.length} of {filteredSaints.length} saints
              </p>
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + SAINTS_PAGE_SIZE)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--action-outline)',
                  color: 'var(--action-outline)',
                }}
              >
                Show more saints
              </button>
            </div>
          ) : null}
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
