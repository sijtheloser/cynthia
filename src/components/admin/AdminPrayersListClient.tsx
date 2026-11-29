'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { reorderDailyPrayerAction } from '@/app/admin/prayers/actions';
import {
  DAILY_PRAYER_CATEGORIES,
  DAILY_PRAYER_CATEGORY_META,
  type AdminDailyPrayerListItem,
  type DailyPrayerCategory,
} from '@/lib/saints/prayer-schemas';

export interface AdminPrayersListClientProps {
  prayers: readonly AdminDailyPrayerListItem[];
}

type CategoryFilter = 'all' | DailyPrayerCategory;

function normalizeSearch(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function compareCategoryPrayers(
  a: AdminDailyPrayerListItem,
  b: AdminDailyPrayerListItem,
): number {
  return (
    a.sort_order - b.sort_order ||
    a.title.localeCompare(b.title) ||
    a.id.localeCompare(b.id)
  );
}

export function AdminPrayersListClient({ prayers }: AdminPrayersListClientProps) {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const categoryCounts = useMemo(() => {
    const counts: Record<DailyPrayerCategory, number> = {
      morning: 0,
      evening: 0,
      devotion: 0,
      common: 0,
    };
    for (const prayer of prayers) {
      counts[prayer.category] += 1;
    }
    return counts;
  }, [prayers]);

  const isSearching = query.trim().length > 0;

  const groupedSections = useMemo(() => {
    const needle = normalizeSearch(query.trim());
    const categoriesToShow =
      selectedCategory === 'all' ? DAILY_PRAYER_CATEGORIES : [selectedCategory];

    return categoriesToShow
      .map((category) => {
        const allInCategory = prayers
          .filter((prayer) => prayer.category === category)
          .sort(compareCategoryPrayers);

        const filtered = needle
          ? allInCategory.filter((prayer) => {
              if (normalizeSearch(prayer.title).includes(needle)) return true;
              if (normalizeSearch(prayer.slug).includes(needle)) return true;
              if (normalizeSearch(prayer.kind).includes(needle)) return true;
              if (prayer.note && normalizeSearch(prayer.note).includes(needle)) return true;
              return false;
            })
          : allInCategory;

        return {
          category,
          meta: DAILY_PRAYER_CATEGORY_META[category],
          prayers: filtered,
          totalInCategory: allInCategory.length,
        };
      })
      .filter((section) => {
        if (selectedCategory !== 'all') return true;
        return section.prayers.length > 0;
      });
  }, [prayers, query, selectedCategory]);

  const totalMatching = groupedSections.reduce((sum, sec) => sum + sec.prayers.length, 0);

  async function handleReorder(id: string, direction: 'up' | 'down') {
    if (reorderingId || isSearching) return;
    setErrorMessage(null);
    setReorderingId(id);

    try {
      const result = await reorderDailyPrayerAction({ id, direction });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      router.refresh();
    } catch {
      setErrorMessage('Could not reorder prayers. Please try again.');
    } finally {
      setReorderingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="card-surface p-4 space-y-4">
        <div
          role="tablist"
          aria-label="Filter daily prayers by category"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
            style={
              selectedCategory === 'all'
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
            All ({prayers.length})
          </button>

          {DAILY_PRAYER_CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            const meta = DAILY_PRAYER_CATEGORY_META[category];
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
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
                {meta.label} ({categoryCounts[category]})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <label htmlFor="admin-prayers-search" className="sr-only">
              Search daily prayers
            </label>
            <input
              id="admin-prayers-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by title, kind, slug, or note…"
              className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
          </div>

          {isSearching ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--action-outline)',
              }}
            >
              Clear search
            </button>
          ) : null}
        </div>

        {isSearching ? (
          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
            Showing {totalMatching} {totalMatching === 1 ? 'prayer' : 'prayers'}. Clear search to
            reorder prayers within a category.
          </p>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-2xl border px-4 py-3 text-sm font-medium"
            style={{
              background: 'var(--gold-soft)',
              borderColor: 'var(--gold-ui)',
              color: 'var(--ink)',
            }}
          >
            {errorMessage}
          </div>
        ) : null}
      </div>

      {prayers.length === 0 ? (
        <section className="card-surface p-6 text-center space-y-3">
          <p className="eyebrow">Daily Prayers</p>
          <h2 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
            No daily prayers yet
          </h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Add Morning Prayers, Evening Prayers, Catholic Devotions, or Common Prayers for the
            family library.
          </p>
          <div className="pt-1">
            <Link
              href="/admin/prayers/new"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--action)',
                color: 'var(--action-ink)',
              }}
            >
              + Add Daily Prayer
            </Link>
          </div>
        </section>
      ) : totalMatching === 0 ? (
        <section className="card-surface p-6 text-center space-y-3">
          <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
            No matching prayers
          </h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Try another search term or switch categories.
          </p>
          {isSearching ? (
            <div>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--action-outline)',
                }}
              >
                Clear search
              </button>
            </div>
          ) : null}
        </section>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((section) => (
            <section
              key={section.category}
              aria-label={section.meta.label}
              className="card-surface p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="font-serif-display text-xl font-medium"
                  style={{ color: 'var(--ink)' }}
                >
                  {section.meta.label}
                </h2>
                <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                  {section.prayers.length}{' '}
                  {section.prayers.length === 1 ? 'prayer' : 'prayers'}
                </span>
              </div>

              {section.prayers.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  No prayers in {section.meta.label} yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {section.prayers.map((prayer, index) => {
                    const isDraft = prayer.status === 'draft';
                    const isBusy = reorderingId !== null;
                    const disableMoveUp = isBusy || isSearching || index === 0;
                    const disableMoveDown =
                      isBusy || isSearching || index === section.prayers.length - 1;

                    return (
                      <li
                        key={prayer.id}
                        className="flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        style={{
                          background: 'var(--surface)',
                          borderColor: 'var(--line)',
                        }}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              className="font-serif-display text-lg font-medium leading-snug"
                              style={{ color: 'var(--ink)' }}
                            >
                              {prayer.title}
                            </h3>
                            <span
                              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                              style={{
                                background: isDraft ? 'var(--gold-soft)' : 'var(--surface-2)',
                                color: isDraft ? 'var(--gold-ink)' : 'var(--ink)',
                              }}
                            >
                              {isDraft ? 'Draft' : 'Published'}
                            </span>
                          </div>

                          <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                            {prayer.kind} · Order {prayer.sort_order} · /prayers/{prayer.slug}
                          </p>

                          {prayer.note ? (
                            <p
                              className="line-clamp-1 text-xs"
                              style={{ color: 'var(--ink-soft)' }}
                            >
                              {prayer.note}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleReorder(prayer.id, 'up')}
                            disabled={disableMoveUp}
                            aria-label={`Move up: ${prayer.title}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-3 text-xs font-semibold transition active:scale-[0.97] disabled:opacity-40"
                            style={{
                              background: 'var(--surface-2)',
                              borderColor: 'var(--line)',
                              color: 'var(--ink)',
                            }}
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
                              <path d="m18 15-6-6-6 6" />
                            </svg>
                            <span className="sr-only">Move up</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleReorder(prayer.id, 'down')}
                            disabled={disableMoveDown}
                            aria-label={`Move down: ${prayer.title}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-3 text-xs font-semibold transition active:scale-[0.97] disabled:opacity-40"
                            style={{
                              background: 'var(--surface-2)',
                              borderColor: 'var(--line)',
                              color: 'var(--ink)',
                            }}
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
                              <path d="m6 9 6 6 6-6" />
                            </svg>
                            <span className="sr-only">Move down</span>
                          </button>

                          <Link
                            href={`/admin/prayers/${prayer.id}`}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
                            style={{
                              background: 'var(--surface)',
                              borderColor: 'var(--action-outline)',
                              color: 'var(--action-outline)',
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
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
