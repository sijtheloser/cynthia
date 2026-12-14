import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRevalidatePath = vi.fn();
const mockRevalidateTag = vi.fn();
const mockRequireAdmin = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}));

vi.mock('@/lib/auth/guards', () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

import { saveSaintAction } from '@/app/admin/saints/actions';
import {
  buildSaintPrayerGroupSearchIndex,
  buildSaintSearchIndex,
  filterIndexedSaintPrayerGroups,
  filterIndexedSaints,
  filterSaintsCatalog,
  groupAndFilterSaintPrayers,
} from '@/lib/saints/catalog-helpers';
import { getPortraitStoragePaths, toPortraitThumbPath } from '@/lib/saints/format';

const REPO_ROOT = process.cwd();

describe('EB Garamond subsetting in src/app/fonts.css', () => {
  it('declares only the 10 latin and latin-ext .woff2 @font-face rules and wires layout.tsx', () => {
    const fontsCss = fs.readFileSync(path.join(REPO_ROOT, 'src', 'app', 'fonts.css'), 'utf8');
    const layoutTsx = fs.readFileSync(path.join(REPO_ROOT, 'src', 'app', 'layout.tsx'), 'utf8');

    const fontFaceMatches = fontsCss.match(/@font-face\s*\{/g) ?? [];
    expect(fontFaceMatches).toHaveLength(10);

    const woff2Urls = [...fontsCss.matchAll(/url\(([^)]+\.woff2)\)\s*format\('woff2'\)/g)].map(
      (match) => match[1].replace(/['"]/g, ''),
    );
    expect(woff2Urls).toHaveLength(10);

    for (const fontUrl of woff2Urls) {
      expect(fontUrl).toMatch(
        /^(\.\.\/\.\.\/node_modules\/)?@fontsource\/eb-garamond\/files\/eb-garamond-latin(-ext)?-(400|500|600)-(normal|italic)\.woff2$/,
      );
      const resolvedFontPath = fontUrl.startsWith('../../node_modules/')
        ? path.resolve(REPO_ROOT, 'src', 'app', fontUrl)
        : path.join(REPO_ROOT, 'node_modules', fontUrl);
      expect(fs.existsSync(resolvedFontPath), `Missing font asset ${fontUrl}`).toBe(true);
    }

    expect(fontsCss).not.toMatch(/\.woff['")]/i);
    expect(fontsCss).not.toMatch(/cyrillic|greek|vietnamese/i);

    expect(layoutTsx).toContain("import './fonts.css';");
    expect(layoutTsx).not.toContain('@fontsource/eb-garamond/');
  });
});

describe('Portrait thumbnail path helpers', () => {
  it('maps UUID .jpg paths to -thumb.jpg and handles non-UUID or empty paths safely', () => {
    const lowerUuid = '11111111-1111-4111-8111-111111111111.jpg';
    const upperUuid = 'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE.JPG';

    expect(toPortraitThumbPath(lowerUuid)).toBe('11111111-1111-4111-8111-111111111111-thumb.jpg');
    expect(toPortraitThumbPath(`/${upperUuid}`)).toBe(
      'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE-thumb.jpg',
    );
    expect(toPortraitThumbPath('therese.jpg')).toBeNull();
    expect(toPortraitThumbPath('folder/11111111-1111-4111-8111-111111111111.jpg')).toBeNull();
    expect(toPortraitThumbPath('11111111-1111-4111-8111-111111111111.png')).toBeNull();
    expect(toPortraitThumbPath('')).toBeNull();
    expect(toPortraitThumbPath('   ')).toBeNull();
    expect(toPortraitThumbPath(null)).toBeNull();
    expect(toPortraitThumbPath(undefined)).toBeNull();

    expect(getPortraitStoragePaths(lowerUuid)).toEqual([
      lowerUuid,
      '11111111-1111-4111-8111-111111111111-thumb.jpg',
    ]);
    expect(getPortraitStoragePaths('therese.jpg')).toEqual(['therese.jpg']);
    expect(getPortraitStoragePaths('  ')).toEqual([]);
    expect(getPortraitStoragePaths(null)).toEqual([]);
  });
});

describe('saveSaintAction portrait_has_thumb and dual-file orphan cleanup', () => {
  const saintId = '11111111-1111-4111-8111-111111111111';
  const portraitA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
  const portraitAThumb = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-thumb.jpg';
  const portraitB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg';

  beforeEach(() => {
    mockRevalidatePath.mockReset();
    mockRevalidateTag.mockReset();
    mockRequireAdmin.mockReset();
  });

  function setupMockSupabase(existingPortraitPath: string | null) {
    const updatePayloads: unknown[] = [];
    const storageRemoveMock = vi.fn().mockResolvedValue({ error: null });

    const fromMock = vi.fn().mockImplementation(() => ({
      select: (columns: string) => {
        if (columns.includes('published_at')) {
          return {
            eq: () => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: saintId,
                  slug: 'joseph',
                  published_at: '2026-03-19T00:00:00Z',
                  portrait_path: existingPortraitPath,
                },
                error: null,
              }),
            }),
          };
        }
        return {
          eq: () => ({
            limit: () => ({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        };
      },
      update: (payload: unknown) => {
        updatePayloads.push(payload);
        return {
          eq: () => Promise.resolve({ error: null }),
        };
      },
    }));

    mockRequireAdmin.mockResolvedValue({
      user: { id: 'admin-1' },
      supabase: {
        from: fromMock,
        rpc: vi.fn().mockResolvedValue({
          data: { id: saintId, slug: 'joseph' },
          error: null,
        }),
        storage: {
          from: () => ({
            remove: storageRemoveMock,
          }),
        },
      },
    });

    return { updatePayloads, storageRemoveMock };
  }

  it('sets portrait_has_thumb=false and dual-deletes replaced portrait when portraitPath is cleared to null', async () => {
    const { updatePayloads, storageRemoveMock } = setupMockSupabase(portraitA);

    const res = await saveSaintAction({
      id: saintId,
      slug: 'joseph',
      status: 'draft',
      name: 'Saint Joseph',
      feastMonth: 3,
      feastDay: 19,
      portraitPath: null,
    });

    expect(res).toEqual({ ok: true, id: saintId, slug: 'joseph', status: 'draft' });
    expect(updatePayloads).toEqual([{ portrait_has_thumb: false }]);
    expect(storageRemoveMock).toHaveBeenCalledWith([portraitA, portraitAThumb]);
  });

  it('sets portrait_has_thumb=true and skips duplicate update when portraitPath stays identical', async () => {
    const replaced = setupMockSupabase(portraitA);
    const resReplaced = await saveSaintAction({
      id: saintId,
      slug: 'joseph',
      status: 'draft',
      name: 'Saint Joseph',
      feastMonth: 3,
      feastDay: 19,
      portraitPath: portraitB,
    });

    expect(resReplaced.ok).toBe(true);
    expect(replaced.updatePayloads).toEqual([{ portrait_has_thumb: true }]);
    expect(replaced.storageRemoveMock).toHaveBeenCalledWith([portraitA, portraitAThumb]);

    const unchanged = setupMockSupabase(portraitB);
    const resUnchanged = await saveSaintAction({
      id: saintId,
      slug: 'joseph',
      status: 'draft',
      name: 'Saint Joseph',
      feastMonth: 3,
      feastDay: 19,
      portraitPath: portraitB,
    });

    expect(resUnchanged.ok).toBe(true);
    expect(unchanged.updatePayloads).toEqual([]);
    expect(unchanged.storageRemoveMock).not.toHaveBeenCalled();
  });
});

describe('Pre-normalized search index equivalence', () => {
  const saints = [
    {
      slug: 'joseph',
      name: 'Saint Joseph',
      subtitle: 'Foster-father of Jesus',
      patron_of: ['Fathers', 'Carpenters', 'Universal Church'],
      feast_month: 3,
      feast_day: 19,
    },
    {
      slug: 'therese',
      name: 'Saint Thérèse of Lisieux',
      subtitle: 'The Little Flower of Jesus',
      patron_of: ['Missions', 'Florists'],
      feast_month: 10,
      feast_day: 1,
    },
    {
      slug: 'anthony',
      name: 'Saint Anthony of Padua',
      subtitle: 'Doctor of the Church',
      patron_of: ['Lost items', 'Travelers'],
      feast_month: 6,
      feast_day: 13,
    },
  ];

  it('filterIndexedSaints matches filterSaintsCatalog across diacritics, patronage, month, and feast queries', () => {
    const indexed = buildSaintSearchIndex(saints);
    const cases = [
      { query: '', month: null, patronage: null },
      { query: 'therese', month: null, patronage: null },
      { query: 'Thérèse', month: null, patronage: null },
      { query: 'lost', month: null, patronage: null },
      { query: '19 March', month: null, patronage: null },
      { query: 'Mar 19', month: null, patronage: null },
      { query: '10-01', month: null, patronage: null },
      { query: '', month: 3, patronage: 'Fathers' },
      { query: 'flower', month: 10, patronage: 'Missions' },
    ];

    for (const filterOptions of cases) {
      expect(filterIndexedSaints(indexed, filterOptions)).toEqual(
        filterSaintsCatalog(saints, filterOptions),
      );
    }

    expect(
      filterIndexedSaints(indexed, { query: 'anthony', includeSlug: true }).map((s) => s.slug),
    ).toEqual(['anthony']);
  });

  it('filterIndexedSaintPrayerGroups matches groupAndFilterSaintPrayers across saint, title, kind, and note', () => {
    const groups = [
      {
        saint: { name: 'Saint Thérèse of Lisieux', slug: 'therese' },
        prayers: [
          { title: 'Little Way Offering', kind: 'Devotion', note: 'Carmelite prayer' },
          { title: 'Rose Prayer', kind: 'Intercession', note: null },
        ],
      },
      {
        saint: { name: 'Saint Joseph', slug: 'joseph' },
        prayers: [
          { title: 'Memorare to Saint Joseph', kind: 'Traditional', note: 'Family protection' },
        ],
      },
    ];

    const indexed = buildSaintPrayerGroupSearchIndex(groups);
    for (const query of ['', '  ', 'therese', 'carmelite', 'memorare', 'traditional', 'family']) {
      expect(filterIndexedSaintPrayerGroups(indexed, query)).toEqual(
        groupAndFilterSaintPrayers(groups, query),
      );
    }
  });
});
