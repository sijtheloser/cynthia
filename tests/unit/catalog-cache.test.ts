// @vitest-environment node
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '@/lib/supabase/database.types';

const mockUnstableCache = vi.fn();
const mockRevalidateTag = vi.fn();
const mockRevalidatePath = vi.fn();
const mockCreateAdminSupabaseClient = vi.fn();
const mockRequireAdmin = vi.fn();

vi.mock('next/cache', () => ({
  unstable_cache: (
    cb: () => Promise<unknown>,
    keyParts?: string[],
    options?: { revalidate?: number; tags?: string[] },
  ) => mockUnstableCache(cb, keyParts, options),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabaseClient: () => mockCreateAdminSupabaseClient(),
}));

vi.mock('@/lib/auth/guards', () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

import {
  deleteStandaloneNovenaAction,
  saveStandaloneNovenaAction,
  setStandaloneNovenaStatusAction,
} from '@/app/admin/novenas/actions';
import {
  CATALOG_CACHE_TTL_SECONDS,
  CATALOG_TAGS,
  dailyPrayerDetailTag,
  getCachedDailyPrayerDetail,
  getCachedDailyPrayersIndex,
  getCachedSaintDetail,
  getCachedSaintNovenaDetail,
  getCachedSaintNovenasIndex,
  getCachedSaintPrayerDetail,
  getCachedSaintPrayersIndex,
  getCachedSaintsIndex,
  getCachedStandaloneNovenaDetail,
  getCachedStandaloneNovenasIndex,
  saintDetailTag,
  standaloneNovenaDetailTag,
} from '@/lib/saints/catalog-cache';

const SAINT_ID = '11111111-1111-4111-8111-111111111111';
const NOVENA_ID = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function createRecordedSupabaseMock(options: { failTables?: string[] } = {}) {
  const selectCalls: Array<{ table: string; columns: string }> = [];
  const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
  const failTables = new Set(options.failTables ?? []);

  const from = vi.fn((table: string) => ({
    select: vi.fn((columns: string) => {
      selectCalls.push({ table, columns });

      if (table === 'saints') {
        const isDetail = columns.includes('background');
        const isPrayerSaint = columns === 'id, slug, name';
        const isNovenaSaint = columns === 'id, slug, name, subtitle, feast_month, feast_day';

        if (isDetail || isPrayerSaint || isNovenaSaint) {
          return {
            eq: vi.fn((col1: string, val1: unknown) => {
              eqCalls.push({ table, col: col1, val: val1 });
              return {
                eq: vi.fn((col2: string, val2: unknown) => {
                  eqCalls.push({ table, col: col2, val: val2 });
                  return {
                    maybeSingle: vi.fn().mockResolvedValue(
                      failTables.has('saints')
                        ? { data: null, error: { code: '500', message: 'db boom' } }
                        : {
                            data: {
                              id: SAINT_ID,
                              slug: 'joseph',
                              name: 'Saint Joseph',
                              subtitle: 'Foster-father of Jesus',
                              feast_month: 3,
                              feast_day: 19,
                              rank: 'Solemnity',
                              lived: 'First century',
                              patron_of: ['Workers'],
                              honours: null,
                              teaser: 'Guardian of the Holy Family.',
                              background: 'Carpenter of Nazareth.',
                              life: ['Paragraph one.'],
                              message_quote: null,
                              message_source: null,
                              message_text: null,
                              portrait_path: null,
                              portrait_alt: 'Portrait of Saint Joseph',
                              portrait_credit: null,
                              portrait_pos_x: 50,
                              portrait_pos_y: 20,
                              tint_primary: '#0a2a59',
                              tint_secondary: '#1c4478',
                              source_url: null,
                            },
                            error: null,
                          },
                    ),
                  };
                }),
              };
            }),
          };
        }

        return {
          eq: vi.fn((col: string, val: unknown) => {
            eqCalls.push({ table, col, val });
            return {
              order: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue(
                    failTables.has('saints')
                      ? { data: null, error: { code: '500', message: 'db boom' } }
                      : {
                          data: [
                            {
                              id: SAINT_ID,
                              slug: 'joseph',
                              name: 'Saint Joseph',
                              subtitle: 'Foster-father of Jesus',
                              feast_month: 3,
                              feast_day: 19,
                              rank: 'Solemnity',
                              patron_of: ['Workers'],
                              teaser: 'Guardian of the Holy Family.',
                              message_quote: null,
                              message_source: null,
                              portrait_path: null,
                              portrait_alt: 'Portrait of Saint Joseph',
                              portrait_pos_x: 50,
                              portrait_pos_y: 20,
                              tint_primary: '#0a2a59',
                              tint_secondary: '#1c4478',
                            },
                          ],
                          error: null,
                        },
                  ),
                }),
              }),
            };
          }),
        };
      }

      if (table === 'daily_prayers') {
        const isDetail = columns.includes('text');
        if (isDetail) {
          return {
            eq: vi.fn((col1: string, val1: unknown) => {
              eqCalls.push({ table, col: col1, val: val1 });
              return {
                eq: vi.fn((col2: string, val2: unknown) => {
                  eqCalls.push({ table, col: col2, val: val2 });
                  return {
                    maybeSingle: vi.fn().mockResolvedValue(
                      failTables.has('daily_prayers')
                        ? { data: null, error: { code: '500', message: 'db boom' } }
                        : {
                            data: {
                              id: 'dp-1',
                              slug: 'morning-offering',
                              title: 'Morning Offering',
                              category: 'morning',
                              kind: 'Traditional',
                              note: null,
                              text: ['O Jesus, through the Immaculate Heart of Mary...'],
                            },
                            error: null,
                          },
                    ),
                  };
                }),
              };
            }),
          };
        }

        return {
          eq: vi.fn((col: string, val: unknown) => {
            eqCalls.push({ table, col, val });
            return {
              order: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue(
                  failTables.has('daily_prayers')
                    ? { data: null, error: { code: '500', message: 'db boom' } }
                    : {
                        data: [
                          {
                            id: 'dp-1',
                            slug: 'morning-offering',
                            title: 'Morning Offering',
                            category: 'morning',
                            kind: 'Traditional',
                            note: null,
                            sort_order: 1,
                          },
                        ],
                        error: null,
                      },
                ),
              }),
            };
          }),
        };
      }

      if (table === 'saint_prayers') {
        if (columns.includes('saints!inner')) {
          return {
            eq: vi.fn((col: string, val: unknown) => {
              eqCalls.push({ table, col, val });
              return {
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      range: vi.fn().mockResolvedValue(
                        failTables.has('saint_prayers')
                          ? { data: null, error: { code: '500', message: 'db boom' } }
                          : {
                              data: [
                                {
                                  id: 'sp-1',
                                  saint_id: SAINT_ID,
                                  slug: 'memorare',
                                  title: 'Memorare to Saint Joseph',
                                  kind: 'Traditional',
                                  note: null,
                                  sort_order: 1,
                                  saints: { status: 'published' },
                                },
                                {
                                  id: 'sp-draft',
                                  saint_id: 'draft-saint',
                                  slug: 'hidden',
                                  title: 'Hidden',
                                  kind: 'Traditional',
                                  note: null,
                                  sort_order: 2,
                                  saints: { status: 'draft' },
                                },
                              ],
                              error: null,
                            },
                      ),
                    }),
                  }),
                }),
              };
            }),
          };
        }

        if (columns.includes('text')) {
          return {
            eq: vi.fn((col1: string, val1: unknown) => {
              eqCalls.push({ table, col: col1, val: val1 });
              return {
                eq: vi.fn((col2: string, val2: unknown) => {
                  eqCalls.push({ table, col: col2, val: val2 });
                  return {
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: {
                        id: 'sp-1',
                        saint_id: SAINT_ID,
                        slug: 'memorare',
                        title: 'Memorare to Saint Joseph',
                        kind: 'Traditional',
                        note: null,
                        text: ['Remember, O most chaste spouse...'],
                      },
                      error: null,
                    }),
                  };
                }),
              };
            }),
          };
        }

        return {
          eq: vi.fn((col: string, val: unknown) => {
            eqCalls.push({ table, col, val });
            return {
              order: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: 'sp-1',
                      slug: 'memorare',
                      title: 'Memorare to Saint Joseph',
                      kind: 'Traditional',
                      note: null,
                      sort_order: 1,
                    },
                  ],
                  error: null,
                }),
              }),
            };
          }),
        };
      }

      if (table === 'saint_novenas') {
        if (columns.includes('saints!inner')) {
          return {
            eq: vi.fn((col: string, val: unknown) => {
              eqCalls.push({ table, col, val });
              return Promise.resolve(
                failTables.has('saint_novenas')
                  ? { data: null, error: { code: '500', message: 'db boom' } }
                  : {
                      data: [
                        {
                          id: 'sn-1',
                          saint_id: SAINT_ID,
                          title: 'Novena to Saint Joseph',
                          when_prayed: 'March 10-18',
                          saints: { status: 'published' },
                        },
                        {
                          id: 'sn-draft',
                          saint_id: 'draft-saint',
                          title: 'Hidden Novena',
                          when_prayed: null,
                          saints: { status: 'draft' },
                        },
                      ],
                      error: null,
                    },
              );
            }),
          };
        }

        return {
          eq: vi.fn((col: string, val: unknown) => {
            eqCalls.push({ table, col, val });
            return {
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: 'sn-1',
                  title: 'Novena to Saint Joseph',
                  when_prayed: 'March 10-18',
                  opening: ['Opening line.'],
                  closing: ['Closing line.'],
                  invocation: 'Saint Joseph, pray for us.',
                  days: Array.from({ length: 9 }, (_, i) => ({
                    theme: `Day ${i + 1}`,
                    text: `Day ${i + 1} text`,
                  })),
                },
                error: null,
              }),
            };
          }),
        };
      }

      if (table === 'standalone_novenas') {
        const isDetail = columns.includes('days');
        if (isDetail) {
          return {
            eq: vi.fn((col1: string, val1: unknown) => {
              eqCalls.push({ table, col: col1, val: val1 });
              return {
                eq: vi.fn((col2: string, val2: unknown) => {
                  eqCalls.push({ table, col: col2, val: val2 });
                  return {
                    maybeSingle: vi.fn().mockResolvedValue(
                      failTables.has('standalone_novenas')
                        ? { data: null, error: { code: '500', message: 'db boom' } }
                        : {
                            data: {
                              id: NOVENA_ID,
                              slug: 'sacred-heart',
                              title: 'Sacred Heart Novena',
                              subtitle: 'General Devotion',
                              when_prayed: 'Any nine days.',
                              opening: ['Opening.'],
                              closing: ['Closing.'],
                              invocation: 'Sacred Heart, have mercy.',
                              days: Array.from({ length: 9 }, (_, i) => ({
                                theme: `Day ${i + 1}`,
                                text: `Text ${i + 1}`,
                              })),
                            },
                            error: null,
                          },
                    ),
                  };
                }),
              };
            }),
          };
        }

        return {
          eq: vi.fn((col: string, val: unknown) => {
            eqCalls.push({ table, col, val });
            return {
              order: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue(
                  failTables.has('standalone_novenas')
                    ? { data: null, error: { code: '500', message: 'db boom' } }
                    : {
                        data: [
                          {
                            id: NOVENA_ID,
                            slug: 'sacred-heart',
                            title: 'Sacred Heart Novena',
                            subtitle: 'General Devotion',
                            when_prayed: 'Any nine days.',
                            sort_order: 1,
                          },
                        ],
                        error: null,
                      },
                ),
              }),
            };
          }),
        };
      }

      throw new Error(`Unexpected table ${table}`);
    }),
  }));

  return {
    supabase: { from } as unknown as SupabaseClient<Database>,
    from,
    selectCalls,
    eqCalls,
  };
}

describe('Two-tier shared catalog cache', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    mockUnstableCache.mockReset();
    mockRevalidateTag.mockReset();
    mockRevalidatePath.mockReset();
    mockCreateAdminSupabaseClient.mockReset();
    mockRequireAdmin.mockReset();
    mockUnstableCache.mockImplementation((cb: () => Promise<unknown>) => cb);
  });

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    }
    if (originalServiceKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
    }
    vi.restoreAllMocks();
  });

  it('uses unstable_cache with TTL 300, exact keys/tags, admin client, lean projections, and published filters', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

    const adminMock = createRecordedSupabaseMock();
    const callerMock = createRecordedSupabaseMock();
    mockCreateAdminSupabaseClient.mockReturnValue(adminMock.supabase);

    const saintsIndex = await getCachedSaintsIndex(callerMock.supabase);
    const dailyIndex = await getCachedDailyPrayersIndex(callerMock.supabase);
    const saintPrayersIndex = await getCachedSaintPrayersIndex(callerMock.supabase);
    const saintNovenasIndex = await getCachedSaintNovenasIndex(callerMock.supabase);
    const standaloneIndex = await getCachedStandaloneNovenasIndex(callerMock.supabase);

    const saintDetail = await getCachedSaintDetail(callerMock.supabase, 'joseph');
    const dailyDetail = await getCachedDailyPrayerDetail(callerMock.supabase, 'morning-offering');
    const saintPrayerDetail = await getCachedSaintPrayerDetail(
      callerMock.supabase,
      'joseph',
      'memorare',
    );
    const saintNovenaDetail = await getCachedSaintNovenaDetail(callerMock.supabase, 'joseph');
    const standaloneDetail = await getCachedStandaloneNovenaDetail(
      callerMock.supabase,
      'sacred-heart',
    );

    expect(callerMock.from).not.toHaveBeenCalled();
    expect(mockCreateAdminSupabaseClient).toHaveBeenCalledTimes(10);

    // Verify keys, TTL, and tags
    const cacheCalls = mockUnstableCache.mock.calls.map(([, keyParts, opts]) => ({
      keyParts,
      opts,
    }));
    expect(cacheCalls).toEqual([
      {
        keyParts: ['catalog:saints-index'],
        opts: { revalidate: CATALOG_CACHE_TTL_SECONDS, tags: [CATALOG_TAGS.saints] },
      },
      {
        keyParts: ['catalog:daily-prayers-index'],
        opts: { revalidate: CATALOG_CACHE_TTL_SECONDS, tags: [CATALOG_TAGS.prayers] },
      },
      {
        keyParts: ['catalog:saint-prayers-index'],
        opts: {
          revalidate: CATALOG_CACHE_TTL_SECONDS,
          tags: [CATALOG_TAGS.saints, CATALOG_TAGS.prayers],
        },
      },
      {
        keyParts: ['catalog:saint-novenas-index'],
        opts: {
          revalidate: CATALOG_CACHE_TTL_SECONDS,
          tags: [CATALOG_TAGS.saints, CATALOG_TAGS.novenas],
        },
      },
      {
        keyParts: ['catalog:standalone-novenas-index'],
        opts: { revalidate: CATALOG_CACHE_TTL_SECONDS, tags: [CATALOG_TAGS.novenas] },
      },
      {
        keyParts: ['catalog:saint:joseph'],
        opts: {
          revalidate: CATALOG_CACHE_TTL_SECONDS,
          tags: [CATALOG_TAGS.saints, saintDetailTag('joseph')],
        },
      },
      {
        keyParts: ['catalog:daily-prayer:morning-offering'],
        opts: {
          revalidate: CATALOG_CACHE_TTL_SECONDS,
          tags: [CATALOG_TAGS.prayers, dailyPrayerDetailTag('morning-offering')],
        },
      },
      {
        keyParts: ['catalog:saint-prayer:joseph:memorare'],
        opts: {
          revalidate: CATALOG_CACHE_TTL_SECONDS,
          tags: [CATALOG_TAGS.saints, saintDetailTag('joseph'), CATALOG_TAGS.prayers],
        },
      },
      {
        keyParts: ['catalog:saint-novena:joseph'],
        opts: {
          revalidate: CATALOG_CACHE_TTL_SECONDS,
          tags: [CATALOG_TAGS.saints, saintDetailTag('joseph'), CATALOG_TAGS.novenas],
        },
      },
      {
        keyParts: ['catalog:standalone-novena:sacred-heart'],
        opts: {
          revalidate: CATALOG_CACHE_TTL_SECONDS,
          tags: [CATALOG_TAGS.novenas, standaloneNovenaDetailTag('sacred-heart')],
        },
      },
    ]);
    expect(CATALOG_CACHE_TTL_SECONDS).toBe(300);

    // Lean index projections omit heavy detail columns
    const indexSelects = adminMock.selectCalls.slice(0, 5);
    expect(indexSelects[0].columns).not.toContain('background');
    expect(indexSelects[0].columns).not.toContain('life');
    expect(indexSelects[1].columns).not.toContain('text');
    expect(indexSelects[2].columns).not.toContain('text');
    expect(indexSelects[3].columns).not.toContain('days');
    expect(indexSelects[4].columns).not.toContain('days');

    // Published filters enforced
    expect(adminMock.eqCalls).toContainEqual({ table: 'saints', col: 'status', val: 'published' });
    expect(adminMock.eqCalls).toContainEqual({
      table: 'daily_prayers',
      col: 'status',
      val: 'published',
    });
    expect(adminMock.eqCalls).toContainEqual({
      table: 'saint_prayers',
      col: 'saints.status',
      val: 'published',
    });
    expect(adminMock.eqCalls).toContainEqual({
      table: 'saint_novenas',
      col: 'saints.status',
      val: 'published',
    });
    expect(adminMock.eqCalls).toContainEqual({
      table: 'standalone_novenas',
      col: 'status',
      val: 'published',
    });

    // Nested saints property stripped and draft rows filtered out
    expect(saintsIndex).toHaveLength(1);
    expect(dailyIndex).toHaveLength(1);
    expect(saintPrayersIndex).toHaveLength(1);
    expect(saintPrayersIndex[0]).not.toHaveProperty('saints');
    expect(saintNovenasIndex).toHaveLength(1);
    expect(saintNovenasIndex[0]).not.toHaveProperty('saints');
    expect(standaloneIndex).toHaveLength(1);

    expect(saintDetail?.saint.slug).toBe('joseph');
    expect(dailyDetail?.slug).toBe('morning-offering');
    expect(saintPrayerDetail?.prayer.slug).toBe('memorare');
    expect(saintNovenaDetail?.novena.days).toHaveLength(9);
    expect(standaloneDetail?.days).toHaveLength(9);
  });

  it('falls back to caller supabase without calling createAdminSupabaseClient or unstable_cache when SUPABASE_SERVICE_ROLE_KEY is absent', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const callerMock = createRecordedSupabaseMock();
    const saints = await getCachedSaintsIndex(callerMock.supabase);
    const detail = await getCachedDailyPrayerDetail(callerMock.supabase, 'morning-offering');

    expect(saints).toHaveLength(1);
    expect(detail?.slug).toBe('morning-offering');
    expect(callerMock.from).toHaveBeenCalled();
    expect(mockUnstableCache).not.toHaveBeenCalled();
    expect(mockCreateAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it('rejects invalid slugs before calling unstable_cache or querying DB', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

    const callerMock = createRecordedSupabaseMock();

    expect(await getCachedSaintDetail(callerMock.supabase, 'Bad Slug!')).toBeNull();
    expect(await getCachedDailyPrayerDetail(callerMock.supabase, '../etc/passwd')).toBeNull();
    expect(await getCachedSaintPrayerDetail(callerMock.supabase, 'joseph', 'bad slug')).toBeNull();
    expect(await getCachedSaintNovenaDetail(callerMock.supabase, '   ')).toBeNull();
    expect(await getCachedStandaloneNovenaDetail(callerMock.supabase, 'UpperCase')).toBeNull();

    expect(mockUnstableCache).not.toHaveBeenCalled();
    expect(mockCreateAdminSupabaseClient).not.toHaveBeenCalled();
    expect(callerMock.from).not.toHaveBeenCalled();
  });

  it('rejects inside unstable_cache on DB error so failures are never cached, degrades cleanly, and falls back on incrementalCache errors', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const failingAdmin = createRecordedSupabaseMock({ failTables: ['saints', 'daily_prayers'] });
    const callerMock = createRecordedSupabaseMock();
    mockCreateAdminSupabaseClient.mockReturnValue(failingAdmin.supabase);

    let capturedSaintsCallback: (() => Promise<unknown>) | null = null;
    mockUnstableCache.mockImplementation((cb: () => Promise<unknown>) => {
      capturedSaintsCallback = cb;
      return cb;
    });

    const saintsResult = await getCachedSaintsIndex(callerMock.supabase);
    expect(saintsResult).toEqual([]);
    expect(consoleErrorSpy).toHaveBeenCalled();
    await expect(capturedSaintsCallback!()).rejects.toThrow();

    const detailResult = await getCachedDailyPrayerDetail(callerMock.supabase, 'morning-offering');
    expect(detailResult).toBeNull();

    // incrementalCache missing -> falls back to callerMock
    mockUnstableCache.mockImplementationOnce(() => async () => {
      throw new Error('Invariant: incrementalCache missing');
    });
    const fallbackSaints = await getCachedSaintsIndex(callerMock.supabase);
    expect(fallbackSaints).toHaveLength(1);
    expect(callerMock.from).toHaveBeenCalledWith('saints');
  });

  it('invalidates novena catalog and per-slug detail tags on save, status change, and delete standalone novena actions', async () => {
    const validDays = Array.from({ length: 9 }, (_, i) => ({
      theme: `Day ${i + 1}`,
      text: `Reflection for day ${i + 1}.`,
    }));

    // 1. saveStandaloneNovenaAction (rename draft slug old-novena -> sacred-heart)
    const saveFromMock = vi.fn().mockReturnValue({
      select: vi.fn((cols: string) => {
        if (cols.includes('published_at')) {
          return {
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: NOVENA_ID,
                  slug: 'old-novena',
                  status: 'draft',
                  published_at: null,
                },
                error: null,
              }),
            }),
          };
        }
        return {
          neq: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { id: NOVENA_ID, slug: 'sacred-heart' },
              error: null,
            }),
          }),
        }),
      }),
    });

    mockRequireAdmin.mockResolvedValueOnce({
      user: { id: ADMIN_ID },
      supabase: { from: saveFromMock },
    });

    const saveRes = await saveStandaloneNovenaAction({
      id: NOVENA_ID,
      slug: 'sacred-heart',
      title: 'Sacred Heart Novena',
      subtitle: 'General Devotion',
      whenPrayed: 'Any nine days.',
      sortOrder: 0,
      status: 'published',
      opening: ['Opening prayer.'],
      closing: ['Closing prayer.'],
      invocation: 'Sacred Heart of Jesus, trust in You.',
      days: validDays,
    });

    expect(saveRes).toEqual({
      ok: true,
      id: NOVENA_ID,
      slug: 'sacred-heart',
      status: 'published',
    });
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:novenas');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:standalone-novena:sacred-heart');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:standalone-novena:old-novena');

    // 2. setStandaloneNovenaStatusAction
    mockRevalidateTag.mockReset();
    const statusFromMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: NOVENA_ID,
              slug: 'sacred-heart',
              title: 'Sacred Heart Novena',
              subtitle: 'General Devotion',
              when_prayed: 'Any nine days.',
              opening: ['Opening prayer.'],
              closing: ['Closing prayer.'],
              invocation: 'Sacred Heart of Jesus, trust in You.',
              days: validDays,
              sort_order: 0,
              status: 'published',
              published_at: '2026-03-01T00:00:00Z',
            },
            error: null,
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    });

    mockRequireAdmin.mockResolvedValueOnce({
      user: { id: ADMIN_ID },
      supabase: { from: statusFromMock },
    });

    const statusRes = await setStandaloneNovenaStatusAction({
      id: NOVENA_ID,
      status: 'draft',
    });
    expect(statusRes).toEqual({
      ok: true,
      id: NOVENA_ID,
      slug: 'sacred-heart',
      status: 'draft',
    });
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:novenas');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:standalone-novena:sacred-heart');

    // 3. deleteStandaloneNovenaAction
    mockRevalidateTag.mockReset();
    const deleteFromMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id: NOVENA_ID, slug: 'sacred-heart' },
            error: null,
          }),
        }),
      }),
      delete: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    });

    mockRequireAdmin.mockResolvedValueOnce({
      user: { id: ADMIN_ID },
      supabase: { from: deleteFromMock },
    });

    const deleteRes = await deleteStandaloneNovenaAction({ id: NOVENA_ID });
    expect(deleteRes).toEqual({ ok: true, id: NOVENA_ID });
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:novenas');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:standalone-novena:sacred-heart');
  });
});
