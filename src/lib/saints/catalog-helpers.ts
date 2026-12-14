import { matchesFeastQuery } from '@/lib/saints/format';

const FEAST_MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

export interface SaintsLibraryFilterOptions {
  query?: string;
  month?: number | null;
  patronage?: string | null;
}

export interface IndexedSaintsFilterOptions<T extends FilterableSaintItem>
  extends SaintsLibraryFilterOptions {
  includeSlug?: boolean;
  predicate?: (saint: T) => boolean;
}

export interface FilterableSaintItem {
  name: string;
  slug?: string;
  subtitle: string | null;
  patron_of: readonly string[];
  feast_month: number;
  feast_day: number;
}

export interface IndexedSaint<T extends FilterableSaintItem = FilterableSaintItem> {
  item: T;
  normalizedName: string;
  normalizedSlug: string;
  normalizedSubtitle: string;
  normalizedPatronageExact: string[];
  normalizedPatronageSearch: string[];
  feastVariants: string[];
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

export interface IndexedSaintPrayerEntry<
  TPrayer extends FilterableSaintPrayerItem = FilterableSaintPrayerItem,
> {
  prayer: TPrayer;
  normalizedTitle: string;
  normalizedKind: string;
  normalizedNote: string;
}

export interface IndexedSaintPrayerGroup<
  TPrayer extends FilterableSaintPrayerItem = FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer> = FilterableSaintPrayerGroup<TPrayer>,
> {
  group: TGroup;
  normalizedSaintName: string;
  prayers: IndexedSaintPrayerEntry<TPrayer>[];
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildFeastSearchVariants(feastMonth: number, feastDay: number): string[] {
  const fullMonth = FEAST_MONTH_NAMES[feastMonth - 1];
  if (!fullMonth) return [];

  const shortMonth = fullMonth.slice(0, 3);
  const dayStr = String(feastDay);
  const paddedDay = dayStr.padStart(2, '0');
  const monthStr = String(feastMonth);
  const paddedMonth = monthStr.padStart(2, '0');

  return [
    `${fullMonth} ${dayStr}`,
    `${dayStr} ${fullMonth}`,
    `${shortMonth} ${dayStr}`,
    `${dayStr} ${shortMonth}`,
    `${monthStr}/${dayStr}`,
    `${paddedMonth}-${paddedDay}`,
  ];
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
 * Pre-normalizes saint metadata once so keystroke filtering avoids repeated Unicode NFKD work.
 */
export function buildSaintSearchIndex<T extends FilterableSaintItem>(
  saints: readonly T[],
): IndexedSaint<T>[] {
  return saints.map((item) => ({
    item,
    normalizedName: normalizeSearchText(item.name),
    normalizedSlug: typeof item.slug === 'string' ? normalizeSearchText(item.slug) : '',
    normalizedSubtitle: item.subtitle ? normalizeSearchText(item.subtitle) : '',
    normalizedPatronageExact: item.patron_of.map((tag) => tag.trim().toLowerCase()),
    normalizedPatronageSearch: item.patron_of.map((tag) => normalizeSearchText(tag)),
    feastVariants: buildFeastSearchVariants(item.feast_month, item.feast_day),
  }));
}

/**
 * Filters a pre-normalized saint search index by month, patronage, optional predicate, and query.
 */
export function filterIndexedSaints<T extends FilterableSaintItem>(
  indexedSaints: readonly IndexedSaint<T>[],
  options: IndexedSaintsFilterOptions<T>,
): T[] {
  const monthFilter =
    options.month && options.month >= 1 && options.month <= 12 ? options.month : null;
  const patronageFilter = options.patronage?.trim().toLowerCase() || null;
  const cleanQuery = options.query?.trim() || '';
  const lowerQuery = cleanQuery.toLowerCase();
  const normalizedQuery = cleanQuery ? normalizeSearchText(cleanQuery) : '';
  const includeSlug = options.includeSlug === true;
  const predicate = options.predicate;

  const results: T[] = [];

  for (const entry of indexedSaints) {
    const saint = entry.item;

    if (predicate && !predicate(saint)) {
      continue;
    }

    if (monthFilter !== null && saint.feast_month !== monthFilter) {
      continue;
    }

    if (patronageFilter !== null && !entry.normalizedPatronageExact.includes(patronageFilter)) {
      continue;
    }

    if (!normalizedQuery) {
      results.push(saint);
      continue;
    }

    if (
      entry.normalizedName.includes(normalizedQuery) ||
      (includeSlug && entry.normalizedSlug.includes(normalizedQuery)) ||
      (entry.normalizedSubtitle && entry.normalizedSubtitle.includes(normalizedQuery)) ||
      entry.normalizedPatronageSearch.some((tag) => tag.includes(normalizedQuery)) ||
      entry.feastVariants.some((variant) => variant.includes(lowerQuery))
    ) {
      results.push(saint);
    }
  }

  return results;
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
 * Pre-normalizes saint prayer groups once for responsive main-thread filtering.
 */
export function buildSaintPrayerGroupSearchIndex<
  TPrayer extends FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer>,
>(groups: readonly TGroup[]): IndexedSaintPrayerGroup<TPrayer, TGroup>[] {
  return groups.map((group) => ({
    group,
    normalizedSaintName: normalizeSearchText(group.saint.name),
    prayers: group.prayers.map((prayer) => ({
      prayer,
      normalizedTitle: normalizeSearchText(prayer.title),
      normalizedKind: normalizeSearchText(prayer.kind),
      normalizedNote: prayer.note ? normalizeSearchText(prayer.note) : '',
    })),
  }));
}

/**
 * Filters a pre-normalized saint prayer group index across saint name, title, kind, and note.
 */
export function filterIndexedSaintPrayerGroups<
  TPrayer extends FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer>,
>(indexedGroups: readonly IndexedSaintPrayerGroup<TPrayer, TGroup>[], query: string): TGroup[] {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return indexedGroups.map((entry) => entry.group);
  }

  const needle = normalizeSearchText(cleanQuery);
  const filtered: TGroup[] = [];

  for (const entry of indexedGroups) {
    if (entry.normalizedSaintName.includes(needle)) {
      filtered.push(entry.group);
      continue;
    }

    const matchingPrayers: TPrayer[] = [];
    for (const prayerEntry of entry.prayers) {
      if (
        prayerEntry.normalizedTitle.includes(needle) ||
        prayerEntry.normalizedKind.includes(needle) ||
        (prayerEntry.normalizedNote && prayerEntry.normalizedNote.includes(needle))
      ) {
        matchingPrayers.push(prayerEntry.prayer);
      }
    }

    if (matchingPrayers.length > 0) {
      filtered.push({
        ...entry.group,
        prayers: matchingPrayers,
      });
    }
  }

  return filtered;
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
