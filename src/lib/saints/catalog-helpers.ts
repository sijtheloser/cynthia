import { matchesFeastQuery } from '@/lib/saints/format';

export interface SaintsLibraryFilterOptions {
  query?: string;
  month?: number | null;
  patronage?: string | null;
}

export interface FilterableSaintItem {
  name: string;
  subtitle: string | null;
  patron_of: readonly string[];
  feast_month: number;
  feast_day: number;
}

export interface FilterableSaintPrayerItem {
  title: string;
  kind: string;
  note: string | null;
}

export interface FilterableSaintPrayerGroup<
  TPrayer extends FilterableSaintPrayerItem = FilterableSaintPrayerItem,
> {
  saint: { name: string };
  prayers: TPrayer[];
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function formatCountdownLabel(daysUntil: number): string {
  if (daysUntil === 0) return 'Feast day today';
  if (daysUntil === 1) return 'Feast day tomorrow';
  return `Feast in ${daysUntil} days`;
}

/**
 * Collects unique non-empty trimmed patronage tags across published saints, sorted alphabetically.
 */
export function derivePatronageTags(
  saints: readonly Pick<FilterableSaintItem, 'patron_of'>[],
): string[] {
  const tags = new Set<string>();
  for (const saint of saints) {
    for (const rawTag of saint.patron_of) {
      const trimmed = rawTag.trim();
      if (trimmed) {
        tags.add(trimmed);
      }
    }
  }
  return Array.from(tags).sort((a, b) => a.localeCompare(b));
}

/**
 * Filters the Saints Library catalog by feast month, patronage chip, and
 * diacritic-insensitive search across name, subtitle, patronage, and feast dates.
 */
export function filterSaintsCatalog<T extends FilterableSaintItem>(
  saints: readonly T[],
  options: SaintsLibraryFilterOptions,
): T[] {
  const monthFilter =
    options.month && options.month >= 1 && options.month <= 12 ? options.month : null;
  const patronageFilter = options.patronage?.trim().toLowerCase() || null;
  const cleanQuery = options.query?.trim() || '';
  const normalizedQuery = cleanQuery ? normalizeSearchText(cleanQuery) : '';

  return saints.filter((saint) => {
    if (monthFilter !== null && saint.feast_month !== monthFilter) {
      return false;
    }

    if (
      patronageFilter !== null &&
      !saint.patron_of.some((tag) => tag.trim().toLowerCase() === patronageFilter)
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    if (normalizeSearchText(saint.name).includes(normalizedQuery)) {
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
}

/**
 * Diacritic-insensitive NFKD filter across saint name, prayer title, kind, and note.
 */
export function groupAndFilterSaintPrayers<
  TPrayer extends FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer>,
>(groups: readonly TGroup[], query: string): TGroup[] {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return [...groups];
  }

  const needle = normalizeSearchText(cleanQuery);
  const filtered: TGroup[] = [];

  for (const group of groups) {
    if (normalizeSearchText(group.saint.name).includes(needle)) {
      filtered.push(group);
      continue;
    }

    const matchingPrayers = group.prayers.filter((prayer) => {
      if (normalizeSearchText(prayer.title).includes(needle)) return true;
      if (normalizeSearchText(prayer.kind).includes(needle)) return true;
      if (prayer.note && normalizeSearchText(prayer.note).includes(needle)) return true;
      return false;
    });

    if (matchingPrayers.length > 0) {
      filtered.push({
        ...group,
        prayers: matchingPrayers,
      });
    }
  }

  return filtered;
}
