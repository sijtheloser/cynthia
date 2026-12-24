'use client';

import Link from 'next/link';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AccountAvatarLink } from '@/components/reader/AccountAvatarLink';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import {
  buildSaintPrayerGroupSearchIndex,
  filterDailyPrayers,
  filterIndexedSaintPrayerGroupsByKind,
  filterNovenas,
  getSaintSortKey,
  sortSaintPrayerGroupsForHub,
  type SaintPrayerFilterKind,
} from '@/lib/saints/catalog-helpers';
import type {
  DailyPrayerCatalogItem,
  PrayersHubData,
  SaintNovenaCatalogItem,
  StandaloneNovenaCatalogItem,
} from '@/lib/saints/prayer-queries';
import type { DailyPrayerCategory, ReaderProfileIdentity } from '@/lib/saints/queries';
import type { DailyPrayerBucket } from '@/lib/saints/rotation';

export type PrayersHubTab = 'daily' | 'novenas' | 'saints';

export interface PrayersHubInitialFilters {
  category?: DailyPrayerCategory | null;
  prayerKind?: SaintPrayerFilterKind;
  query?: string;
}

export interface PrayersHubClientProps {
  data: PrayersHubData;
  initialTab?: PrayersHubTab;
  activeTimeBucket?: DailyPrayerBucket;
  initialFilters?: PrayersHubInitialFilters;
  profileIdentity?: ReaderProfileIdentity;
}

const SAINT_NOVENAS_PAGE_SIZE = 12;
const SAINT_PRAYER_GROUPS_PAGE_SIZE = 15;
const BACK_TO_TOP_SCROLL_Y = 560;

const DAILY_SECTIONS: readonly {
  category: DailyPrayerCategory;
  heading: string;
  chipLabel: string;
  timeBadge: string | null;
}[] = [
  { category: 'morning', heading: 'Morning Prayers', chipLabel: 'Morning', timeBadge: 'For this morning' },
  { category: 'evening', heading: 'Evening Prayers', chipLabel: 'Evening', timeBadge: 'For tonight' },
  { category: 'devotion', heading: 'Catholic Devotions', chipLabel: 'Devotions', timeBadge: 'For midday' },
  { category: 'common', heading: 'Common Prayers', chipLabel: 'Common', timeBadge: null },
];

const HUB_TABS: readonly { id: PrayersHubTab; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'novenas', label: 'Novenas' },
  { id: 'saints', label: 'Saint Prayers' },
];

const SAINT_PRAYER_FILTER_OPTIONS: readonly { id: SaintPrayerFilterKind; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'written', label: 'Written by Saints' },
  { id: 'missal', label: 'Roman Missal' },
  { id: 'intercession', label: 'Intercessions' },
];

function getNovenaStatusLabel(
  item: Pick<
    SaintNovenaCatalogItem | StandaloneNovenaCatalogItem,
    'completedCount' | 'nextDay' | 'hasIntention' | 'whenPrayed'
  >,
): string {
  if (item.completedCount === 9) {
    return 'Nine days · completed';
  }
  if (item.completedCount > 0) {
    return `Day ${item.nextDay} of 9 · ${item.completedCount} prayed`;
  }
  if (item.hasIntention) {
    return 'Intention saved · Day 1 ready';
  }
  return item.whenPrayed?.trim() || 'Nine days of prayer';
}

function shouldShowDailyKind(kind: string): boolean {
  const normalized = kind.trim().toLowerCase();
  return Boolean(normalized) && normalized !== 'traditional';
}

function sortSaintNovenas(items: readonly SaintNovenaCatalogItem[]): SaintNovenaCatalogItem[] {
  return [...items].sort((a, b) => {
    const aToday = a.isSaintOfTheDay ? 1 : 0;
    const bToday = b.isSaintOfTheDay ? 1 : 0;
    if (aToday !== bToday) return bToday - aToday;

    const aActive = a.completedCount > 0 && a.completedCount < 9 ? 1 : 0;
    const bActive = b.completedCount > 0 && b.completedCount < 9 ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;

    return getSaintSortKey(a.saint.name).localeCompare(getSaintSortKey(b.saint.name));
  });
}

function ProgressStrip({ completedDays, completedCount }: { completedDays: boolean[]; completedCount: number }) {
  return (
    <div
      className="grid grid-cols-9 gap-1.5"
      role="img"
      aria-label={`${completedCount} of 9 days prayed`}
    >
      {completedDays.map((completed, index) => (
        <span
          key={index}
          className="h-2 rounded-full"
          style={{
            background: completed ? 'var(--gold-ui)' : 'var(--surface-2)',
          }}
        />
      ))}
    </div>
  );
}

export function PrayersHubClient({
  data,
  initialTab = 'daily',
  activeTimeBucket,
  initialFilters,
  profileIdentity,
}: PrayersHubClientProps) {
  const [activeTab, setActiveTab] = useState<PrayersHubTab>(initialTab);
  const [dailyCategory, setDailyCategory] = useState<DailyPrayerCategory | null>(
    initialFilters?.category ?? null,
  );
  const [dailyQuery, setDailyQuery] = useState(
    initialTab === 'daily' ? (initialFilters?.query ?? '') : '',
  );
  const [novenaQuery, setNovenaQuery] = useState(
    initialTab === 'novenas' ? (initialFilters?.query ?? '') : '',
  );
  const [saintQuery, setSaintQuery] = useState(
    initialTab === 'saints' ? (initialFilters?.query ?? '') : '',
  );
  const [saintPrayerKind, setSaintPrayerKind] = useState<SaintPrayerFilterKind>(
    initialFilters?.prayerKind ?? 'all',
  );
  const [visibleSaintNovenasCount, setVisibleSaintNovenasCount] = useState(SAINT_NOVENAS_PAGE_SIZE);
  const [visibleSaintGroupsCount, setVisibleSaintGroupsCount] = useState(
    SAINT_PRAYER_GROUPS_PAGE_SIZE,
  );
  const [browseExpandedMap, setBrowseExpandedMap] = useState<Record<string, boolean>>({});
  const [searchExpandedMap, setSearchExpandedMap] = useState<Record<string, boolean>>({});
  const [showBackToTop, setShowBackToTop] = useState(false);

  const deferredDailyQuery = useDeferredValue(dailyQuery);
  const deferredNovenaQuery = useDeferredValue(novenaQuery);
  const deferredSaintQuery = useDeferredValue(saintQuery);

  const populatedDailyCategories = useMemo(() => {
    const present = new Set<DailyPrayerCategory>();
    for (const prayer of data.dailyPrayers) {
      present.add(prayer.category);
    }
    return DAILY_SECTIONS.filter((section) => present.has(section.category));
  }, [data.dailyPrayers]);

  const dailySections = useMemo(() => {
    const filtered = filterDailyPrayers(data.dailyPrayers, {
      category: dailyCategory,
      query: deferredDailyQuery,
    });
    const grouped = new Map<DailyPrayerCategory, DailyPrayerCatalogItem[]>();
    for (const prayer of filtered) {
      const existing = grouped.get(prayer.category);
      if (existing) {
        existing.push(prayer);
      } else {
        grouped.set(prayer.category, [prayer]);
      }
    }

    return DAILY_SECTIONS.map((section) => ({
      ...section,
      prayers: grouped.get(section.category) ?? [],
    })).filter((section) => section.prayers.length > 0);
  }, [data.dailyPrayers, dailyCategory, deferredDailyQuery]);

  const filteredStandaloneNovenas = useMemo(
    () => filterNovenas(data.standaloneNovenas, deferredNovenaQuery),
    [data.standaloneNovenas, deferredNovenaQuery],
  );

  const sortedSaintNovenas = useMemo(
    () => sortSaintNovenas(data.saintNovenas),
    [data.saintNovenas],
  );

  const filteredSaintNovenas = useMemo(
    () => filterNovenas(sortedSaintNovenas, deferredNovenaQuery),
    [sortedSaintNovenas, deferredNovenaQuery],
  );

  const visibleSaintNovenas = useMemo(
    () => filteredSaintNovenas.slice(0, visibleSaintNovenasCount),
    [filteredSaintNovenas, visibleSaintNovenasCount],
  );
  const hasMoreSaintNovenas = visibleSaintNovenas.length < filteredSaintNovenas.length;

  const sortedSaintGroups = useMemo(
    () => sortSaintPrayerGroupsForHub(data.saintPrayerGroups),
    [data.saintPrayerGroups],
  );

  const indexedSaintGroups = useMemo(
    () => buildSaintPrayerGroupSearchIndex(sortedSaintGroups),
    [sortedSaintGroups],
  );

  const filteredSaintGroups = useMemo(
    () =>
      filterIndexedSaintPrayerGroupsByKind(
        indexedSaintGroups,
        deferredSaintQuery,
        saintPrayerKind,
      ),
    [indexedSaintGroups, deferredSaintQuery, saintPrayerKind],
  );

  const visibleSaintGroups = useMemo(
    () => filteredSaintGroups.slice(0, visibleSaintGroupsCount),
    [filteredSaintGroups, visibleSaintGroupsCount],
  );
  const hasMoreSaintGroups = visibleSaintGroups.length < filteredSaintGroups.length;

  const isSearchingDaily = deferredDailyQuery.trim().length > 0;
  const isSearchingNovenas = deferredNovenaQuery.trim().length > 0;
  const isSearchingSaints = deferredSaintQuery.trim().length > 0;
  const isFilteringSaints = isSearchingSaints || saintPrayerKind !== 'all';
  const defaultBrowseExpanded = data.saintPrayerGroups.length <= 8;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();
    if (activeTab !== 'daily') {
      params.set('tab', activeTab);
    }
    if (activeTab === 'daily') {
      if (dailyCategory) params.set('cat', dailyCategory);
      const q = deferredDailyQuery.trim();
      if (q) params.set('q', q);
    } else if (activeTab === 'novenas') {
      const q = deferredNovenaQuery.trim();
      if (q) params.set('q', q);
    } else if (activeTab === 'saints') {
      if (saintPrayerKind !== 'all') params.set('kind', saintPrayerKind);
      const q = deferredSaintQuery.trim();
      if (q) params.set('q', q);
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [
    activeTab,
    dailyCategory,
    deferredDailyQuery,
    deferredNovenaQuery,
    saintPrayerKind,
    deferredSaintQuery,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > BACK_TO_TOP_SCROLL_Y);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  function isGroupExpanded(saintId: string): boolean {
    if (isFilteringSaints) {
      return searchExpandedMap[saintId] ?? true;
    }
    return browseExpandedMap[saintId] ?? defaultBrowseExpanded;
  }

  function handleNovenaQueryChange(nextQuery: string) {
    setNovenaQuery(nextQuery);
    setVisibleSaintNovenasCount(SAINT_NOVENAS_PAGE_SIZE);
  }

  function handleSaintQueryChange(nextQuery: string) {
    setSaintQuery(nextQuery);
    setSearchExpandedMap({});
    setVisibleSaintGroupsCount(SAINT_PRAYER_GROUPS_PAGE_SIZE);
  }

  function handleSaintKindChange(nextKind: SaintPrayerFilterKind) {
    setSaintPrayerKind(nextKind);
    setSearchExpandedMap({});
    setVisibleSaintGroupsCount(SAINT_PRAYER_GROUPS_PAGE_SIZE);
  }

  function toggleGroup(saintId: string) {
    const current = isGroupExpanded(saintId);
    if (isFilteringSaints) {
      setSearchExpandedMap((prev) => ({ ...prev, [saintId]: !current }));
      return;
    }
    setBrowseExpandedMap((prev) => ({ ...prev, [saintId]: !current }));
  }

  function handleBackToTop() {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  const activeNovenaCount = data.activeNovenas.length;

  return (
    <main className="px-5 pt-5 pb-[calc(var(--tabbar-h)+80px+var(--safe-bottom))] space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="eyebrow">Pray with the Church</p>
          <h1
            className="font-serif-display text-[28px] font-medium leading-tight sm:text-3xl"
            style={{ color: 'var(--ink)' }}
          >
            Prayers
          </h1>
          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
            Daily prayers, nine-day novenas, and saint intercessions
          </p>
        </div>

        <AccountAvatarLink
          firstName={profileIdentity?.firstName}
          lastName={profileIdentity?.lastName}
          displayName={profileIdentity?.displayName}
        />
      </header>

      <div
        className="sticky top-0 z-20 -mx-5 space-y-2.5 border-b px-5 pt-2 pb-3"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div
          role="tablist"
          aria-label="Prayer sections"
          className="grid grid-cols-3 gap-1.5 rounded-2xl p-1"
          style={{ background: 'var(--surface-2)' }}
        >
          {HUB_TABS.map((tab) => {
            const selected = activeTab === tab.id;
            const showActiveBadge = tab.id === 'novenas' && activeNovenaCount > 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-1.5 text-xs font-semibold transition sm:px-2 sm:text-sm"
                style={
                  selected
                    ? {
                        background: 'var(--action)',
                        color: 'var(--action-ink)',
                      }
                    : {
                        color: 'var(--muted)',
                      }
                }
              >
                <span>{tab.label}</span>
                {showActiveBadge ? (
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-bold"
                    style={
                      selected
                        ? {
                            background: 'var(--action-ink)',
                            color: 'var(--action)',
                          }
                        : {
                            background: 'var(--gold-soft)',
                            color: 'var(--gold-ink)',
                          }
                    }
                  >
                    {activeNovenaCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {activeTab === 'daily' && data.dailyPrayers.length > 0 ? (
          <div className="space-y-2.5">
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
                value={dailyQuery}
                onChange={(event) => setDailyQuery(event.target.value)}
                placeholder="Search daily prayers..."
                aria-label="Search daily prayers"
                className="min-h-[44px] w-full rounded-2xl border py-2 pl-10 pr-12 text-sm outline-none transition"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />

              {dailyQuery.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setDailyQuery('')}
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

            {populatedDailyCategories.length > 1 ? (
              <div
                className="flex gap-2 overflow-x-auto pb-0.5"
                role="group"
                aria-label="Filter daily prayers by category"
              >
                <button
                  type="button"
                  aria-pressed={dailyCategory === null}
                  onClick={() => setDailyCategory(null)}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98]"
                  style={
                    dailyCategory === null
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

                {populatedDailyCategories.map((section) => {
                  const active = dailyCategory === section.category;
                  return (
                    <button
                      key={section.category}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDailyCategory(active ? null : section.category)}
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
                      {section.chipLabel}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'novenas' &&
        (data.standaloneNovenas.length > 0 || data.saintNovenas.length > 0) ? (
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
              value={novenaQuery}
              onChange={(event) => handleNovenaQueryChange(event.target.value)}
              placeholder="Search novenas by saint or devotion..."
              aria-label="Search novenas"
              className="min-h-[44px] w-full rounded-2xl border py-2 pl-10 pr-12 text-sm outline-none transition"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />

            {novenaQuery.length > 0 ? (
              <button
                type="button"
                onClick={() => handleNovenaQueryChange('')}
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
        ) : null}

        {activeTab === 'saints' ? (
          <div className="space-y-2.5">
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
                value={saintQuery}
                onChange={(event) => handleSaintQueryChange(event.target.value)}
                placeholder="Search by saint, prayer, or theme..."
                aria-label="Search saint prayers"
                className="min-h-[44px] w-full rounded-2xl border py-2 pl-10 pr-12 text-sm outline-none transition"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />

              {saintQuery.length > 0 ? (
                <button
                  type="button"
                  onClick={() => handleSaintQueryChange('')}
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

            {data.saintPrayerGroups.length > 0 ? (
              <div
                className="flex gap-2 overflow-x-auto pb-0.5"
                role="group"
                aria-label="Filter saint prayers by type"
              >
                {SAINT_PRAYER_FILTER_OPTIONS.map((option) => {
                  const active = saintPrayerKind === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSaintKindChange(option.id)}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.98]"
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
            ) : null}
          </div>
        ) : null}
      </div>

      {activeTab === 'daily' ? (
        <div role="tabpanel" aria-label="Daily" className="space-y-5">
          {dailySections.length > 0 ? (
            dailySections.map((section) => {
              const isCurrentTime =
                Boolean(activeTimeBucket) && activeTimeBucket === section.category && section.timeBadge;
              return (
                <section key={section.category} className="space-y-2.5" aria-label={section.heading}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <h2
                        className="font-serif-display text-xl font-medium"
                        style={{ color: 'var(--ink)' }}
                      >
                        {section.heading}
                      </h2>
                      {isCurrentTime ? (
                        <span
                          className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide"
                          style={{
                            background: 'var(--gold-soft)',
                            color: 'var(--gold-ink)',
                          }}
                        >
                          {section.timeBadge}
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-xs font-medium" style={{ color: 'var(--muted)' }}>
                      {section.prayers.length}
                    </span>
                  </div>

                  <div className="card-surface overflow-hidden">
                    <ul className="[&>li+li]:border-t [&>li+li]:border-[var(--line)]">
                      {section.prayers.map((prayer) => (
                        <li key={prayer.id}>
                          <Link
                            href={`/prayers/${prayer.slug}`}
                            prefetch={false}
                            className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3 transition active:scale-[0.99]"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <h3
                                className="font-serif-display truncate text-[17px] font-medium leading-snug"
                                style={{ color: 'var(--ink)' }}
                              >
                                {prayer.title}
                              </h3>
                              {prayer.note || shouldShowDailyKind(prayer.kind) ? (
                                <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                                  {[
                                    shouldShowDailyKind(prayer.kind) ? prayer.kind : null,
                                    prayer.note?.trim() || null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              ) : null}
                            </div>

                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4 shrink-0"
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
                      ))}
                    </ul>
                  </div>
                </section>
              );
            })
          ) : (
            <section className="card-surface p-6 text-center space-y-3">
              <p className="eyebrow">Daily Prayers</p>
              <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                {data.dailyPrayers.length === 0
                  ? 'Daily prayers are being prepared'
                  : 'No matching prayers found'}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                {data.dailyPrayers.length === 0
                  ? 'Published morning, evening, and devotional prayers will appear here.'
                  : 'Try another search term or category.'}
              </p>
              {isSearchingDaily || dailyCategory !== null ? (
                <button
                  type="button"
                  onClick={() => {
                    setDailyQuery('');
                    setDailyCategory(null);
                  }}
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
        </div>
      ) : null}

      {activeTab === 'novenas' ? (
        <div role="tabpanel" aria-label="Novenas" className="space-y-6">
          {data.activeNovenas.length > 0 && !isSearchingNovenas ? (
            <section className="space-y-2.5" aria-label="Active Novenas">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                  Active Novenas
                </h2>
                <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                  {data.activeNovenas.length}{' '}
                  {data.activeNovenas.length === 1 ? 'novena' : 'novenas'}
                </span>
              </div>

              <ul className="space-y-3">
                {data.activeNovenas.map((novena) => (
                  <li key={novena.key} className="card-surface p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="eyebrow">Day {novena.nextDay} of 9</p>
                        <h3
                          className="font-serif-display text-lg font-semibold leading-snug"
                          style={{ color: 'var(--ink)' }}
                        >
                          {novena.title}
                        </h3>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          {novena.subtitle}
                        </p>
                      </div>

                      <Link
                        href={novena.href}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full px-4 text-xs font-semibold transition active:scale-[0.98]"
                        style={{
                          background: 'var(--action)',
                          color: 'var(--action-ink)',
                        }}
                      >
                        Pray Day {novena.nextDay}
                      </Link>
                    </div>

                    <ProgressStrip
                      completedDays={novena.completedDays}
                      completedCount={novena.completedCount}
                    />

                    {novena.intention ? (
                      <p
                        className="line-clamp-2 rounded-xl px-3 py-2 text-xs italic leading-relaxed"
                        style={{
                          background: 'var(--surface-2)',
                          color: 'var(--ink-soft)',
                        }}
                      >
                        &ldquo;{novena.intention}&rdquo;
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {filteredStandaloneNovenas.length > 0 ? (
            <section className="space-y-2.5" aria-label="General Devotion Novenas">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                  General Devotion Novenas
                </h2>
                <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                  {filteredStandaloneNovenas.length}
                </span>
              </div>

              <div className="card-surface overflow-hidden">
                <ul className="[&>li+li]:border-t [&>li+li]:border-[var(--line)]">
                  {filteredStandaloneNovenas.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/prayers/novenas/${item.slug}`}
                        prefetch={false}
                        className="block space-y-2.5 px-4 py-3.5 transition active:scale-[0.99]"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"
                            style={{ background: 'var(--gold-soft)', color: 'var(--gold-ui)' }}
                            aria-hidden="true"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="h-5 w-5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={1.9}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M12 3c1.6 1.8 2.2 3 2.2 4.1a2.2 2.2 0 0 1-4.4 0C9.8 6 10.4 4.8 12 3Z" />
                              <path d="M9 12h6v9H9z" />
                              <path d="M12 9.5V12" />
                            </svg>
                          </span>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="truncate text-xs font-medium" style={{ color: 'var(--muted)' }}>
                              {item.subtitle?.trim() || 'General Devotion'}
                            </p>
                            <h3
                              className="font-serif-display truncate text-[17px] font-semibold leading-snug"
                              style={{ color: 'var(--ink)' }}
                            >
                              {item.title}
                            </h3>
                            <p className="truncate text-xs" style={{ color: 'var(--ink-soft)' }}>
                              {getNovenaStatusLabel(item)}
                            </p>
                          </div>

                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4 shrink-0"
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
                        </div>

                        {item.completedCount > 0 ? (
                          <ProgressStrip
                            completedDays={item.completedDays}
                            completedCount={item.completedCount}
                          />
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          <section className="space-y-2.5" aria-label="Saint Novenas">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                Saint Novenas
              </h2>
              {filteredSaintNovenas.length > 0 ? (
                <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                  {filteredSaintNovenas.length}
                </span>
              ) : null}
            </div>

            {filteredSaintNovenas.length > 0 ? (
              <div className="space-y-3">
                <ul className="space-y-2.5">
                  {visibleSaintNovenas.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/saints/${item.saint.slug}/novena`}
                        prefetch={false}
                        className="card-surface block space-y-2.5 p-3.5 transition active:scale-[0.99]"
                      >
                        <div className="flex items-center gap-3">
                          <SaintPortrait
                            name={item.saint.name}
                            portraitPath={item.saint.portrait_path}
                            portraitAlt=""
                            portraitPosX={item.saint.portrait_pos_x}
                            portraitPosY={item.saint.portrait_pos_y}
                            tintPrimary={item.saint.tint_primary}
                            tintSecondary={item.saint.tint_secondary}
                            size="thumb"
                            portraitHasThumb={item.saint.portrait_has_thumb === true}
                            className="h-12 w-12 shrink-0 rounded-2xl"
                            monogramClassName="text-xl"
                          />

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-xs font-medium" style={{ color: 'var(--muted)' }}>
                                {item.saint.name}
                              </p>
                              {item.isSaintOfTheDay ? (
                                <span
                                  className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide"
                                  style={{
                                    background: 'var(--gold-soft)',
                                    color: 'var(--gold-ink)',
                                  }}
                                >
                                  Saint of the Day
                                </span>
                              ) : null}
                            </div>

                            <h3
                              className="font-serif-display truncate text-[17px] font-semibold leading-snug"
                              style={{ color: 'var(--ink)' }}
                            >
                              {item.title}
                            </h3>

                            <p className="truncate text-xs" style={{ color: 'var(--ink-soft)' }}>
                              {getNovenaStatusLabel(item)}
                            </p>
                          </div>

                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4 shrink-0"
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
                        </div>

                        {item.completedCount > 0 ? (
                          <ProgressStrip
                            completedDays={item.completedDays}
                            completedCount={item.completedCount}
                          />
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>

                {hasMoreSaintNovenas ? (
                  <div className="flex flex-col items-center gap-2 pt-1">
                    <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                      Showing {visibleSaintNovenas.length} of {filteredSaintNovenas.length} saint novenas
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleSaintNovenasCount((prev) => prev + SAINT_NOVENAS_PAGE_SIZE)
                      }
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
                      style={{
                        background: 'var(--surface)',
                        borderColor: 'var(--action-outline)',
                        color: 'var(--action-outline)',
                      }}
                    >
                      Show more novenas
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="card-surface p-6 text-center space-y-3">
                <p className="eyebrow">Saint Novenas</p>
                <h3 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                  {data.saintNovenas.length === 0
                    ? 'No novenas published yet'
                    : 'No matching novenas found'}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                  {data.saintNovenas.length === 0
                    ? 'Nine-day novenas for published saints will appear here.'
                    : 'Try another saint name or devotion.'}
                </p>
                {isSearchingNovenas ? (
                  <button
                    type="button"
                    onClick={() => handleNovenaQueryChange('')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
                    style={{
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }}
                  >
                    Clear search
                  </button>
                ) : null}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {activeTab === 'saints' ? (
        <div role="tabpanel" aria-label="Saint Prayers" className="space-y-3">
          {filteredSaintGroups.length > 0 ? (
            <div className="space-y-3">
              {isFilteringSaints ? (
                <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                  {hasMoreSaintGroups
                    ? `Showing ${visibleSaintGroups.length} of ${filteredSaintGroups.length} matching saints`
                    : `${filteredSaintGroups.length} ${
                        filteredSaintGroups.length === 1 ? 'matching saint' : 'matching saints'
                      }`}
                </p>
              ) : null}

              <ul className="space-y-2.5">
                {visibleSaintGroups.map((group) => {
                  const expanded = isGroupExpanded(group.saint.id);
                  const prayerCount = group.prayers.length;

                  return (
                    <li key={group.saint.id} className="card-surface overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => toggleGroup(group.saint.id)}
                        className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition active:scale-[0.99]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <SaintPortrait
                            name={group.saint.name}
                            portraitPath={group.saint.portrait_path}
                            portraitAlt=""
                            portraitPosX={group.saint.portrait_pos_x}
                            portraitPosY={group.saint.portrait_pos_y}
                            tintPrimary={group.saint.tint_primary}
                            tintSecondary={group.saint.tint_secondary}
                            size="thumb"
                            portraitHasThumb={group.saint.portrait_has_thumb === true}
                            className="h-11 w-11 shrink-0 rounded-xl"
                            monogramClassName="text-xl"
                          />

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h2
                                className="font-serif-display truncate text-[17px] font-semibold leading-snug"
                                style={{ color: 'var(--ink)' }}
                              >
                                {group.saint.name}
                              </h2>
                              {group.isSaintOfTheDay ? (
                                <span
                                  className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide"
                                  style={{
                                    background: 'var(--gold-soft)',
                                    color: 'var(--gold-ink)',
                                  }}
                                >
                                  Today
                                </span>
                              ) : null}
                            </div>
                            <p className="text-xs" style={{ color: 'var(--muted)' }}>
                              {prayerCount} {prayerCount === 1 ? 'prayer' : 'prayers'}
                            </p>
                          </div>
                        </div>

                        <svg
                          viewBox="0 0 24 24"
                          className={`h-4 w-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.9}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ color: 'var(--muted)' }}
                          aria-hidden="true"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>

                      {expanded ? (
                        <div className="border-t" style={{ borderColor: 'var(--line)' }}>
                          <ul className="[&>li+li]:border-t [&>li+li]:border-[var(--line)]">
                            {group.prayers.map((prayer) => (
                              <li key={prayer.id}>
                                <Link
                                  href={`/saints/${group.saint.slug}/prayers/${prayer.slug}`}
                                  prefetch={false}
                                  className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2.5 transition active:scale-[0.99]"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="eyebrow">{prayer.kind}</p>
                                    <h3
                                      className="font-serif-display truncate text-base font-medium"
                                      style={{ color: 'var(--ink)' }}
                                    >
                                      {prayer.title}
                                    </h3>
                                    {prayer.note ? (
                                      <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                                        {prayer.note}
                                      </p>
                                    ) : null}
                                  </div>

                                  <svg
                                    viewBox="0 0 24 24"
                                    className="h-4 w-4 shrink-0"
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
                            ))}
                          </ul>

                          <div
                            className="border-t px-4 py-1"
                            style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
                          >
                            <Link
                              href={`/saints/${group.saint.slug}/prayers`}
                              prefetch={false}
                              className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold underline underline-offset-4"
                              style={{ color: 'var(--action-outline)' }}
                            >
                              All {group.saint.name} prayers &amp; novena
                            </Link>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              {hasMoreSaintGroups ? (
                <div className="flex flex-col items-center gap-2 pt-1">
                  <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                    Showing {visibleSaintGroups.length} of {filteredSaintGroups.length} saints
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleSaintGroupsCount((prev) => prev + SAINT_PRAYER_GROUPS_PAGE_SIZE)
                    }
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
            </div>
          ) : (
            <section className="card-surface p-6 text-center space-y-3" aria-label="No prayers found">
              <p className="eyebrow">Saint Prayers</p>
              <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                {data.saintPrayerGroups.length === 0
                  ? 'Saint prayers are being prepared'
                  : 'No matching prayers found'}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                {data.saintPrayerGroups.length === 0
                  ? 'Prayers from published saints will appear here.'
                  : 'Try another saint name, prayer title, or filter.'}
              </p>
              {isFilteringSaints ? (
                <button
                  type="button"
                  onClick={() => {
                    handleSaintQueryChange('');
                    handleSaintKindChange('all');
                  }}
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
        </div>
      ) : null}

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
