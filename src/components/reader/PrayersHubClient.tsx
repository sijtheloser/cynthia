'use client';

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { AccountAvatarLink } from '@/components/reader/AccountAvatarLink';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import {
  buildSaintPrayerGroupSearchIndex,
  filterIndexedSaintPrayerGroups,
} from '@/lib/saints/catalog-helpers';
import type {
  DailyPrayerCatalogItem,
  PrayersHubData,
  SaintNovenaCatalogItem,
  StandaloneNovenaCatalogItem,
} from '@/lib/saints/prayer-queries';
import type { DailyPrayerCategory, ReaderProfileIdentity } from '@/lib/saints/queries';

export type PrayersHubTab = 'daily' | 'novenas' | 'saints';

export interface PrayersHubClientProps {
  data: PrayersHubData;
  initialTab?: PrayersHubTab;
  profileIdentity?: ReaderProfileIdentity;
}

const DAILY_SECTIONS: readonly { category: DailyPrayerCategory; heading: string }[] = [
  { category: 'morning', heading: 'Morning Prayers' },
  { category: 'evening', heading: 'Evening Prayers' },
  { category: 'devotion', heading: 'Catholic Devotions' },
  { category: 'common', heading: 'Common Prayers' },
];

const HUB_TABS: readonly { id: PrayersHubTab; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'novenas', label: 'Novenas' },
  { id: 'saints', label: 'Saint Prayers' },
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

export function PrayersHubClient({
  data,
  initialTab = 'daily',
  profileIdentity,
}: PrayersHubClientProps) {
  const [activeTab, setActiveTab] = useState<PrayersHubTab>(initialTab);
  const [query, setQuery] = useState('');
  const [browseExpandedMap, setBrowseExpandedMap] = useState<Record<string, boolean>>({});
  const [searchExpandedMap, setSearchExpandedMap] = useState<Record<string, boolean>>({});

  const dailySections = useMemo(() => {
    const grouped = new Map<DailyPrayerCategory, DailyPrayerCatalogItem[]>();
    for (const prayer of data.dailyPrayers) {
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
  }, [data.dailyPrayers]);

  const deferredQuery = useDeferredValue(query);
  const indexedSaintGroups = useMemo(
    () => buildSaintPrayerGroupSearchIndex(data.saintPrayerGroups),
    [data.saintPrayerGroups],
  );

  const filteredSaintGroups = useMemo(
    () => filterIndexedSaintPrayerGroups(indexedSaintGroups, deferredQuery),
    [indexedSaintGroups, deferredQuery],
  );

  const isSearching = deferredQuery.trim().length > 0;
  const defaultBrowseExpanded = data.saintPrayerGroups.length <= 8;

  function isGroupExpanded(saintId: string): boolean {
    if (isSearching) {
      return searchExpandedMap[saintId] ?? true;
    }
    return browseExpandedMap[saintId] ?? defaultBrowseExpanded;
  }

  function handleQueryChange(nextQuery: string) {
    setQuery(nextQuery);
    setSearchExpandedMap({});
  }

  function toggleGroup(saintId: string) {
    const current = isGroupExpanded(saintId);
    if (isSearching) {
      setSearchExpandedMap((prev) => ({ ...prev, [saintId]: !current }));
      return;
    }
    setBrowseExpandedMap((prev) => ({ ...prev, [saintId]: !current }));
  }

  return (
    <main className="px-5 pt-5 pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))] space-y-5">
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
        role="tablist"
        aria-label="Prayer sections"
        className="grid grid-cols-3 gap-1.5 rounded-2xl p-1"
        style={{ background: 'var(--surface-2)' }}
      >
        {HUB_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className="flex min-h-[44px] items-center justify-center rounded-xl px-2 text-xs font-semibold transition sm:text-sm"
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
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'daily' ? (
        <div role="tabpanel" aria-label="Daily" className="space-y-6">
          {dailySections.length > 0 ? (
            dailySections.map((section) => (
              <section key={section.category} className="space-y-3" aria-label={section.heading}>
                <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                  {section.heading}
                </h2>
                <ul className="space-y-2.5">
                  {section.prayers.map((prayer) => (
                    <li key={prayer.id}>
                      <Link
                        href={`/prayers/${prayer.slug}`}
                        prefetch={false}
                        className="card-surface flex min-h-[64px] items-center justify-between gap-3 px-4 py-3.5 transition active:scale-[0.99]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="eyebrow">{prayer.kind}</p>
                          <h3
                            className="font-serif-display truncate text-lg font-medium"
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
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <section className="card-surface p-6 text-center space-y-2">
              <p className="eyebrow">Daily Prayers</p>
              <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                Daily prayers are being prepared
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                Published morning, evening, and devotional prayers will appear here.
              </p>
            </section>
          )}
        </div>
      ) : null}

      {activeTab === 'novenas' ? (
        <div role="tabpanel" aria-label="Novenas" className="space-y-6">
          {data.activeNovenas.length > 0 ? (
            <section className="space-y-3" aria-label="Active Novenas">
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

                    <div
                      className="grid grid-cols-9 gap-1.5"
                      role="img"
                      aria-label={`${novena.completedCount} of 9 days prayed`}
                    >
                      {novena.completedDays.map((completed, index) => (
                        <span
                          key={index}
                          className="h-2 rounded-full"
                          style={{
                            background: completed ? 'var(--gold-ui)' : 'var(--surface-2)',
                          }}
                        />
                      ))}
                    </div>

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

          {data.standaloneNovenas.length > 0 ? (
            <section className="space-y-3" aria-label="General Devotion Novenas">
              <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                General Devotion Novenas
              </h2>

              <ul className="space-y-3">
                {data.standaloneNovenas.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/prayers/novenas/${item.slug}`}
                      prefetch={false}
                      className="card-surface block p-4 space-y-3 transition active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3.5">
                        <span
                          className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl"
                          style={{ background: 'var(--gold-soft)', color: 'var(--gold-ui)' }}
                          aria-hidden="true"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="h-6 w-6"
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
                            className="font-serif-display truncate text-lg font-semibold leading-snug"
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
                      </div>

                      <div
                        className="grid grid-cols-9 gap-1.5"
                        role="img"
                        aria-label={`${item.completedCount} of 9 days prayed`}
                      >
                        {item.completedDays.map((completed, index) => (
                          <span
                            key={index}
                            className="h-2 rounded-full"
                            style={{
                              background: completed ? 'var(--gold-ui)' : 'var(--surface-2)',
                            }}
                          />
                        ))}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="space-y-3" aria-label="Saint Novenas">
            <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
              Saint Novenas
            </h2>

            {data.saintNovenas.length > 0 ? (
              <ul className="space-y-3">
                {data.saintNovenas.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/saints/${item.saint.slug}/novena`}
                      prefetch={false}
                      className="card-surface block p-4 space-y-3 transition active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3.5">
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
                          className="h-14 w-14 shrink-0 rounded-2xl"
                          monogramClassName="text-2xl"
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
                            className="font-serif-display truncate text-lg font-semibold leading-snug"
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
                      </div>

                      <div
                        className="grid grid-cols-9 gap-1.5"
                        role="img"
                        aria-label={`${item.completedCount} of 9 days prayed`}
                      >
                        {item.completedDays.map((completed, index) => (
                          <span
                            key={index}
                            className="h-2 rounded-full"
                            style={{
                              background: completed ? 'var(--gold-ui)' : 'var(--surface-2)',
                            }}
                          />
                        ))}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="card-surface p-6 text-center space-y-2">
                <p className="eyebrow">Saint Novenas</p>
                <h3 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                  No novenas published yet
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                  Nine-day novenas for published saints will appear here.
                </p>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {activeTab === 'saints' ? (
        <div role="tabpanel" aria-label="Saint Prayers" className="space-y-4">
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
              placeholder="Search by saint, prayer, or theme..."
              aria-label="Search saint prayers"
              className="min-h-[48px] w-full rounded-2xl border py-2.5 pl-10 pr-12 text-sm outline-none transition"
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

          {filteredSaintGroups.length > 0 ? (
            <ul className="space-y-3">
              {filteredSaintGroups.map((group) => {
                const expanded = isGroupExpanded(group.saint.id);
                const prayerCount = group.prayers.length;

                return (
                  <li key={group.saint.id} className="card-surface overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => toggleGroup(group.saint.id)}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition active:scale-[0.99]"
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
                              className="font-serif-display truncate text-lg font-semibold leading-snug"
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
                        className={`h-5 w-5 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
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
                      <div className="border-t px-4 py-3 space-y-2.5" style={{ borderColor: 'var(--line)' }}>
                        <ul className="space-y-2">
                          {group.prayers.map((prayer) => (
                            <li key={prayer.id}>
                              <Link
                                href={`/saints/${group.saint.slug}/prayers/${prayer.slug}`}
                                prefetch={false}
                                className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition active:scale-[0.99]"
                                style={{
                                  background: 'var(--bg)',
                                  borderColor: 'var(--line)',
                                }}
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

                        <Link
                          href={`/saints/${group.saint.slug}/prayers`}
                          prefetch={false}
                          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold underline underline-offset-4"
                          style={{ color: 'var(--action-outline)' }}
                        >
                          All {group.saint.name} prayers &amp; novena
                        </Link>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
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
                  : 'Try another saint name, prayer title, or theme.'}
              </p>
              {isSearching ? (
                <button
                  type="button"
                  onClick={() => handleQueryChange('')}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
                  style={{
                    background: 'var(--action)',
                    color: 'var(--action-ink)',
                  }}
                >
                  Clear search
                </button>
              ) : null}
            </section>
          )}
        </div>
      ) : null}
    </main>
  );
}
