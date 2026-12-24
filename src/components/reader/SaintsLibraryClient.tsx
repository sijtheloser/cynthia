'use client';

import Link from 'next/link';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AccountAvatarLink } from '@/components/reader/AccountAvatarLink';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import {
  buildSaintSearchIndex,
  deriveInitialLetters,
  filterIndexedSaints,
  formatCountdownLabel,
  FULL_MONTH_NAMES,
  getSaintInitialLetter,
  groupSaintsByMonth,
  sortSaintsForBrowseMode,
  type SaintsBrowseMode,
} from '@/lib/saints/catalog-helpers';
import { formatFeastLabel, getSaintTeaser } from '@/lib/saints/format';
import type { ReaderProfileIdentity, SaintLibraryItem } from '@/lib/saints/queries';
import { daysUntilFeast, type CalendarDateParts } from '@/lib/saints/rotation';

const SAINTS_PAGE_SIZE = 15;
const MONTH_SECTION_INITIAL_LIMIT = 12;
const TOP_PATRONAGES_LIMIT = 15;
const BACK_TO_TOP_SCROLL_Y = 560;

const BROWSE_MODE_OPTIONS: readonly { id: SaintsBrowseMode; label: string }[] = [
  { id: 'month', label: 'By Month' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'az', label: 'A–Z' },
];

export interface SaintsLibraryInitialFilters {
  view?: SaintsBrowseMode;
  month?: number | null;
  patronage?: string | null;
  letter?: string | null;
  query?: string;
}

export interface SaintsLibraryClientProps {
  saints: SaintLibraryItem[];
  favouriteSaintIds: string[];
  activeDate: CalendarDateParts;
  profileIdentity?: ReaderProfileIdentity;
  initialFilters?: SaintsLibraryInitialFilters;
}

interface SaintListCardProps {
  saint: SaintLibraryItem;
  isSaved: boolean;
  activeDate: CalendarDateParts;
}

function SaintListCard({ saint, isSaved, activeDate }: SaintListCardProps) {
  const daysUntil = daysUntilFeast(
    { month: saint.feast_month, day: saint.feast_day },
    activeDate,
  );
  const feastLabel = formatFeastLabel(saint.feast_month, saint.feast_day);
  const teaserText = saint.subtitle?.trim() || getSaintTeaser(saint.teaser, '', 110);

  return (
    <li>
      <Link
        href={`/saints/${saint.slug}`}
        prefetch={false}
        className="card-surface flex min-h-[72px] items-center gap-3 p-3 transition active:scale-[0.99]"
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
          className="h-14 w-14 shrink-0 rounded-2xl"
          monogramClassName="text-xl"
        />

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <h2
                className="font-serif-display truncate text-[17px] font-semibold leading-snug"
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
            <p className="line-clamp-1 text-xs leading-snug" style={{ color: 'var(--ink-soft)' }}>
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
}

export function SaintsLibraryClient({
  saints,
  favouriteSaintIds,
  activeDate,
  profileIdentity,
  initialFilters,
}: SaintsLibraryClientProps) {
  const [browseMode, setBrowseMode] = useState<SaintsBrowseMode>(
    initialFilters?.view === 'upcoming' || initialFilters?.view === 'az'
      ? initialFilters.view
      : 'month',
  );
  const [query, setQuery] = useState(initialFilters?.query ?? '');
  const [selectedMonth, setSelectedMonth] = useState<number | null>(
    initialFilters?.month && initialFilters.month >= 1 && initialFilters.month <= 12
      ? initialFilters.month
      : null,
  );
  const [selectedPatronage, setSelectedPatronage] = useState<string | null>(
    initialFilters?.patronage?.trim() || null,
  );
  const [selectedLetter, setSelectedLetter] = useState<string | null>(
    initialFilters?.letter?.trim().toUpperCase() || null,
  );
  const [patronageDrawerOpen, setPatronageDrawerOpen] = useState(false);
  const [showAllPatronages, setShowAllPatronages] = useState(false);
  const [visibleCount, setVisibleCount] = useState(SAINTS_PAGE_SIZE);
  const [showAllInMonth, setShowAllInMonth] = useState<Record<number, boolean>>({});
  const [showBackToTop, setShowBackToTop] = useState(false);

  const monthGroups = useMemo(
    () => groupSaintsByMonth(saints, activeDate.month),
    [saints, activeDate.month],
  );
  const defaultExpandedMonth = monthGroups[0]?.month ?? null;

  const [expandedMonths, setExpandedMonths] = useState<Record<number, boolean>>(() =>
    defaultExpandedMonth !== null ? { [defaultExpandedMonth]: true } : {},
  );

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

  const isSearching = deferredQuery.trim().length > 0;
  const hasSearchOrDrawerFilter = Boolean(
    isSearching || selectedMonth !== null || selectedPatronage !== null,
  );
  const hasActiveFilters = Boolean(
    query.trim() ||
      selectedMonth !== null ||
      selectedPatronage !== null ||
      (browseMode === 'az' && selectedLetter !== null),
  );

  const filteredWithoutLetter = useMemo(() => {
    const base = filterIndexedSaints(indexedSaints, {
      query: deferredQuery,
      month: selectedMonth,
      patronage: selectedPatronage,
    });
    return sortSaintsForBrowseMode(base, browseMode, activeDate);
  }, [indexedSaints, deferredQuery, selectedMonth, selectedPatronage, browseMode, activeDate]);

  const availableLetters = useMemo(
    () => deriveInitialLetters(filteredWithoutLetter),
    [filteredWithoutLetter],
  );

  const filteredSaints = useMemo(() => {
    if (browseMode === 'az' && selectedLetter !== null) {
      return filteredWithoutLetter.filter(
        (saint) => getSaintInitialLetter(saint.name) === selectedLetter,
      );
    }
    return filteredWithoutLetter;
  }, [filteredWithoutLetter, browseMode, selectedLetter]);

  const visibleSaints = useMemo(
    () => filteredSaints.slice(0, visibleCount),
    [filteredSaints, visibleCount],
  );
  const hasMoreSaints = visibleSaints.length < filteredSaints.length;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();
    if (browseMode !== 'month') {
      params.set('view', browseMode);
    }
    if (selectedMonth !== null) {
      params.set('month', String(selectedMonth));
    }
    if (selectedPatronage !== null) {
      params.set('patronage', selectedPatronage);
    }
    if (browseMode === 'az' && selectedLetter !== null) {
      params.set('letter', selectedLetter);
    }
    const cleanQuery = deferredQuery.trim();
    if (cleanQuery) {
      params.set('q', cleanQuery);
    }
    const searchString = params.toString();
    const nextUrl = `${window.location.pathname}${searchString ? `?${searchString}` : ''}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [browseMode, selectedMonth, selectedPatronage, selectedLetter, deferredQuery]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > BACK_TO_TOP_SCROLL_Y);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  function handleBrowseModeChange(nextMode: SaintsBrowseMode) {
    setBrowseMode(nextMode);
    setVisibleCount(SAINTS_PAGE_SIZE);
    if (nextMode !== 'az') {
      setSelectedLetter(null);
    }
  }

  function handleQueryChange(nextQuery: string) {
    setQuery(nextQuery);
    setVisibleCount(SAINTS_PAGE_SIZE);
  }

  function handleMonthFilterClear() {
    setSelectedMonth(null);
    setVisibleCount(SAINTS_PAGE_SIZE);
  }

  function handlePatronageChange(nextPatronage: string | null) {
    setSelectedPatronage(nextPatronage);
    setVisibleCount(SAINTS_PAGE_SIZE);
  }

  function handleLetterChange(nextLetter: string | null) {
    setSelectedLetter(nextLetter);
    setVisibleCount(SAINTS_PAGE_SIZE);
  }

  function toggleMonthExpanded(month: number) {
    setExpandedMonths((prev) => ({
      ...prev,
      [month]: !prev[month],
    }));
  }

  function clearAllFilters() {
    setQuery('');
    setSelectedMonth(null);
    setSelectedPatronage(null);
    setSelectedLetter(null);
    setVisibleCount(SAINTS_PAGE_SIZE);
  }

  function handleBackToTop() {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  const showGroupedByMonth = browseMode === 'month' && !hasSearchOrDrawerFilter;
  const activeMonthLabel =
    selectedMonth !== null ? (FULL_MONTH_NAMES[selectedMonth - 1] ?? `Month ${selectedMonth}`) : null;
  const showActiveFilterChips = Boolean(
    selectedMonth !== null ||
      selectedPatronage !== null ||
      (browseMode === 'az' && selectedLetter !== null),
  );

  return (
    <main className="px-5 pt-5 pb-[calc(var(--tabbar-h)+80px+var(--safe-bottom))] space-y-4">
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

      <section
        className="sticky top-0 z-20 -mx-5 space-y-2.5 border-b px-5 pt-2 pb-3"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
        aria-label="Search and filter saints"
      >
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

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Browse saints order"
            className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-2xl p-1"
            style={{ background: 'var(--surface-2)' }}
          >
            {BROWSE_MODE_OPTIONS.map((option) => {
              const active = browseMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleBrowseModeChange(option.id)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl px-1.5 text-[11px] font-semibold transition active:scale-[0.98] sm:px-2 sm:text-xs"
                  style={
                    active
                      ? {
                          background: 'var(--action)',
                          color: 'var(--action-ink)',
                        }
                      : {
                          color: 'var(--muted)',
                        }
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {patronageTags.length > 0 ? (
            <button
              type="button"
              aria-expanded={patronageDrawerOpen}
              onClick={() => setPatronageDrawerOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition active:scale-[0.98]"
              style={
                selectedPatronage !== null || patronageDrawerOpen
                  ? {
                      background: 'var(--surface)',
                      borderColor: 'var(--action-outline)',
                      color: 'var(--action-outline)',
                    }
                  : {
                      background: 'var(--surface)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink-soft)',
                    }
              }
            >
              <span>Patronage</span>
              {selectedPatronage !== null ? (
                <span
                  className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-bold"
                  style={{
                    background: 'var(--action)',
                    color: 'var(--action-ink)',
                  }}
                >
                  1
                </span>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className={`h-3.5 w-3.5 transition-transform ${patronageDrawerOpen ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              )}
            </button>
          ) : null}
        </div>

        {patronageDrawerOpen && patronageTags.length > 0 ? (
          <div
            className="max-h-[200px] space-y-2 overflow-y-auto overscroll-contain rounded-2xl border p-3"
            style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
          >
            <div
              className="flex flex-wrap gap-2"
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
                        background: 'var(--surface-2)',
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
                            background: 'var(--surface-2)',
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
                    background: 'var(--bg)',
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

        {browseMode === 'az' && availableLetters.length > 0 ? (
          <div
            className="flex gap-1.5 overflow-x-auto pb-0.5"
            role="group"
            aria-label="Filter by letter"
          >
            <button
              type="button"
              aria-pressed={selectedLetter === null}
              onClick={() => handleLetterChange(null)}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border px-3 text-xs font-semibold transition active:scale-[0.98]"
              style={
                selectedLetter === null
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
              All
            </button>
            {availableLetters.map((letter) => {
              const active = selectedLetter === letter;
              return (
                <button
                  key={letter}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleLetterChange(active ? null : letter)}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border px-2 text-xs font-semibold transition active:scale-[0.98]"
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
                  {letter}
                </button>
              );
            })}
          </div>
        ) : null}

        {showActiveFilterChips ? (
          <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
            {activeMonthLabel ? (
              <button
                type="button"
                onClick={handleMonthFilterClear}
                aria-label={`Remove month filter ${activeMonthLabel}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98]"
                style={{
                  background: 'var(--gold-soft)',
                  borderColor: 'var(--gold-ui)',
                  color: 'var(--gold-ink)',
                }}
              >
                <span>{activeMonthLabel}</span>
                <span aria-hidden="true">×</span>
              </button>
            ) : null}

            {selectedPatronage ? (
              <button
                type="button"
                onClick={() => handlePatronageChange(null)}
                aria-label={`Remove patronage filter ${selectedPatronage}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98]"
                style={{
                  background: 'var(--gold-soft)',
                  borderColor: 'var(--gold-ui)',
                  color: 'var(--gold-ink)',
                }}
              >
                <span>{selectedPatronage}</span>
                <span aria-hidden="true">×</span>
              </button>
            ) : null}

            {browseMode === 'az' && selectedLetter ? (
              <button
                type="button"
                onClick={() => handleLetterChange(null)}
                aria-label={`Remove letter filter ${selectedLetter}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98]"
                style={{
                  background: 'var(--gold-soft)',
                  borderColor: 'var(--gold-ui)',
                  color: 'var(--gold-ink)',
                }}
              >
                <span>Letter {selectedLetter}</span>
                <span aria-hidden="true">×</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-semibold underline-offset-2 hover:underline"
              style={{ color: 'var(--action-outline)' }}
            >
              Clear all
            </button>
          </div>
        ) : null}
      </section>

      {saints.length === 0 ? (
        <section className="card-surface p-6 text-center space-y-3" aria-label="No saints found">
          <p className="eyebrow">No matching saints</p>
          <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
            The library is being prepared
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            Published saints will appear here once they are ready.
          </p>
        </section>
      ) : showGroupedByMonth ? (
        <section aria-label="Saints catalog" className="space-y-3">
          {monthGroups.map((group) => {
            const isExpanded = Boolean(expandedMonths[group.month]);
            const isShowingAll = Boolean(showAllInMonth[group.month]);
            const displayedSaints = isShowingAll
              ? group.saints
              : group.saints.slice(0, MONTH_SECTION_INITIAL_LIMIT);
            const hasMoreInMonth = group.saints.length > MONTH_SECTION_INITIAL_LIMIT && !isShowingAll;
            const isCurrentMonth = group.month === activeDate.month;

            return (
              <div key={group.month} className="space-y-2.5">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleMonthExpanded(group.month)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition active:scale-[0.99]"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="font-serif-display text-xl font-medium leading-tight"
                      style={{ color: 'var(--ink)' }}
                    >
                      {group.label}
                    </span>
                    {isCurrentMonth ? (
                      <span
                        className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide"
                        style={{
                          background: 'var(--gold-soft)',
                          color: 'var(--gold-ink)',
                        }}
                      >
                        This month
                      </span>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                      {group.saints.length} {group.saints.length === 1 ? 'saint' : 'saints'}
                    </span>
                    <svg
                      viewBox="0 0 24 24"
                      className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ color: 'var(--muted)' }}
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </div>
                </button>

                {isExpanded ? (
                  <div className="space-y-2.5">
                    <ul className="space-y-2.5">
                      {displayedSaints.map((saint) => (
                        <SaintListCard
                          key={saint.id}
                          saint={saint}
                          isSaved={favouriteSet.has(saint.id)}
                          activeDate={activeDate}
                        />
                      ))}
                    </ul>

                    {hasMoreInMonth ? (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setShowAllInMonth((prev) => ({ ...prev, [group.month]: true }))
                          }
                          className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-5 text-xs font-semibold transition active:scale-[0.98]"
                          style={{
                            background: 'var(--surface)',
                            borderColor: 'var(--action-outline)',
                            color: 'var(--action-outline)',
                          }}
                        >
                          Show all {group.saints.length} in {group.label}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>
      ) : filteredSaints.length > 0 ? (
        <section aria-label="Saints catalog" className="space-y-3">
          {hasSearchOrDrawerFilter ? (
            <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              {hasMoreSaints
                ? `Showing ${visibleSaints.length} of ${filteredSaints.length} matching saints`
                : `${filteredSaints.length} ${
                    filteredSaints.length === 1 ? 'matching saint' : 'matching saints'
                  }`}
            </p>
          ) : null}

          <ul className="space-y-2.5">
            {visibleSaints.map((saint) => (
              <SaintListCard
                key={saint.id}
                saint={saint}
                isSaved={favouriteSet.has(saint.id)}
                activeDate={activeDate}
              />
            ))}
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
            Nothing matched those filters
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            Try another name, feast date, month, or patronage.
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

      {showBackToTop ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-h)+16px+var(--safe-bottom))] z-30 mx-auto flex max-w-[480px] justify-end px-4">
          <button
            type="button"
            onClick={handleBackToTop}
            aria-label="Back to top"
            className="pointer-events-auto inline-flex min-h-[44px] items-center gap-1 rounded-full border px-4 text-xs font-semibold shadow-md transition active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--action-outline)',
            }}
          >
            <span aria-hidden="true">↑</span>
            <span>Top</span>
          </button>
        </div>
      ) : null}
    </main>
  );
}
