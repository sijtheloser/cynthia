import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSaintsListClient, type AdminSaintListItem } from '@/components/admin/AdminSaintsListClient';
import { FavouriteSaintCard } from '@/components/reader/FavouriteButton';
import { PrayersHubClient } from '@/components/reader/PrayersHubClient';
import { SaintsLibraryClient } from '@/components/reader/SaintsLibraryClient';
import { TabBar } from '@/components/reader/TabBar';
import { loadPrayersHubData, type PrayersHubData } from '@/lib/saints/prayer-queries';
import {
  loadSaintsLibraryData,
  loadTodayScreenData,
  type SaintLibraryItem,
} from '@/lib/saints/queries';
import type { Database } from '@/lib/supabase/database.types';
import { config as middlewareConfig } from '@/middleware';

const mockCreateServerSupabaseClient = vi.fn();
const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockCookies = vi.fn();
const mockUsePathname = vi.fn<() => string>();
const mockRouterRefresh = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ refresh: mockRouterRefresh }),
}));

vi.mock('next/headers', () => ({
  cookies: () => mockCookies(),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    prefetch,
    children,
    ...rest
  }: {
    href: string;
    prefetch?: boolean;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a
      href={typeof href === 'string' ? href : String(href)}
      data-prefetch={prefetch === false ? 'false' : 'default'}
      {...rest}
    >
      {children}
    </a>
  ),
}));

const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SAINT_1_ID = '11111111-1111-4111-8111-111111111111';
const SAINT_2_ID = '22222222-2222-4222-8222-222222222222';

function createTodayMockSupabase(options: {
  heroTeaser: string | null;
  heroBackground?: string;
  userId?: string | null;
}) {
  const saintSelectCalls: string[] = [];
  const saintsRows = [
    {
      id: SAINT_1_ID,
      slug: 'joseph',
      name: 'Saint Joseph',
      subtitle: 'Foster-father of Jesus',
      feast_month: 3,
      feast_day: 19,
      rank: 'Solemnity',
      teaser: options.heroTeaser,
      message_quote: 'Trust God in silence.',
      message_source: 'Christian tradition',
      portrait_path: null,
      portrait_alt: 'Portrait of Saint Joseph',
      portrait_pos_x: 50,
      portrait_pos_y: 20,
      tint_primary: '#0a2a59',
      tint_secondary: '#1c4478',
    },
    {
      id: SAINT_2_ID,
      slug: 'cuthbert',
      name: 'Saint Cuthbert',
      subtitle: 'Bishop of Lindisfarne',
      feast_month: 3,
      feast_day: 20,
      rank: 'Memorial',
      teaser: 'Monk and bishop of Northumbria.',
      message_quote: null,
      message_source: null,
      portrait_path: null,
      portrait_alt: 'Portrait of Saint Cuthbert',
      portrait_pos_x: 50,
      portrait_pos_y: 20,
      tint_primary: '#0a2a59',
      tint_secondary: '#1c4478',
    },
  ];

  const from = vi.fn((table: string) => {
    if (table === 'saints') {
      return {
        select: vi.fn((columns: string) => {
          saintSelectCalls.push(columns);
          if (columns.includes('background')) {
            return {
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      ...saintsRows[0],
                      lived: 'First century',
                      honours: null,
                      background:
                        options.heroBackground ?? 'Joseph was a quiet carpenter of Nazareth.',
                      life: ['Joseph guarded the Holy Family.'],
                      message_text: null,
                      portrait_credit: null,
                      source_url: null,
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }

          return {
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({
                    data: saintsRows,
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }),
      };
    }

    if (table === 'daily_prayers') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        }),
      };
    }

    if (table === 'user_favourites') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
      };
    }

    if (table === 'user_novena_progress' || table === 'user_standalone_novena_progress') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        }),
      };
    }

    if (table === 'saint_prayers') {
      return {
        select: vi.fn((columns: string) => {
          if (columns.includes('saints!inner')) {
            return {
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      range: vi.fn().mockResolvedValue({
                        data: [
                          {
                            id: 'sp-1',
                            saint_id: SAINT_1_ID,
                            slug: 'memorare',
                            title: 'Memorare to Saint Joseph',
                            kind: 'Traditional',
                            note: null,
                            sort_order: 1,
                            saints: { status: 'published' },
                          },
                        ],
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            };
          }

          return {
            eq: vi.fn().mockReturnValue({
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
            }),
          };
        }),
      };
    }

    if (table === 'saint_novenas') {
      return {
        select: vi.fn((columns: string) => {
          if (columns.includes('saints!inner')) {
            return {
              eq: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: 'n-1',
                    saint_id: SAINT_1_ID,
                    title: 'Novena to Saint Joseph',
                    when_prayed: null,
                    saints: { status: 'published' },
                  },
                ],
                error: null,
              }),
            };
          }

          return {
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: 'n-1', title: 'Novena to Saint Joseph', when_prayed: null },
                error: null,
              }),
            }),
          };
        }),
      };
    }

    if (table === 'profiles') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: USER_ID,
                email: 'reader@example.com',
                first_name: 'Maria',
                last_name: 'Goretti',
                display_name: null,
                role: 'user',
                password_configured: true,
                reader_step: 1,
                theme_pref: 'system',
              },
              error: null,
            }),
          }),
        }),
      };
    }

    throw new Error(`Unexpected table ${table}`);
  });

  const supabase = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: options.userId === null ? null : { id: options.userId ?? USER_ID } },
        error: null,
      }),
    },
    from,
  } as unknown as SupabaseClient<Database>;

  return { supabase, saintSelectCalls };
}

describe('Middleware matcher', () => {
  it('excludes /api/og/** and /offline while matching /api/offline-pack and reader/admin/account routes', () => {
    const matcherRegex = new RegExp(`^${middlewareConfig.matcher[0]}$`);

    expect(matcherRegex.test('/api/og')).toBe(false);
    expect(matcherRegex.test('/api/og/saint/francis')).toBe(false);
    expect(matcherRegex.test('/offline')).toBe(false);
    expect(matcherRegex.test('/offline/x')).toBe(false);

    expect(matcherRegex.test('/')).toBe(true);
    expect(matcherRegex.test('/saints/joseph')).toBe(true);
    expect(matcherRegex.test('/prayers')).toBe(true);
    expect(matcherRegex.test('/favourites')).toBe(true);
    expect(matcherRegex.test('/account')).toBe(true);
    expect(matcherRegex.test('/admin/saints')).toBe(true);
    expect(matcherRegex.test('/api/offline-pack')).toBe(true);
  });
});

describe('Auth & profile guards', () => {
  beforeEach(() => {
    mockCreateServerSupabaseClient.mockReset();
    mockRedirect.mockClear();
  });

  it('getCurrentUserProfile returns null when signed out without querying profiles', async () => {
    const fromMock = vi.fn();
    mockCreateServerSupabaseClient.mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      },
      from: fromMock,
    });

    const { getCurrentUserProfile } = await import('@/lib/auth/guards');
    const profile = await getCurrentUserProfile();

    expect(profile).toBeNull();
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('getCurrentUserProfile queries unified fields when signed in and requireAdmin gates via it', async () => {
    const selectMock = vi.fn();
    const profileRow = {
      id: USER_ID,
      email: 'admin@example.com',
      first_name: 'Admin',
      last_name: 'User',
      display_name: null,
      role: 'user' as 'user' | 'admin',
      password_configured: true,
      reader_step: 2,
      theme_pref: 'dark' as const,
    };

    mockCreateServerSupabaseClient.mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: USER_ID } }, error: null }),
      },
      from: vi.fn((table: string) => {
        expect(table).toBe('profiles');
        return {
          select: selectMock.mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: profileRow, error: null }),
            }),
          }),
        };
      }),
    });

    const { getCurrentUserProfile, requireAdmin } = await import('@/lib/auth/guards');

    const profile = await getCurrentUserProfile();
    expect(profile).toEqual(profileRow);
    expect(selectMock).toHaveBeenCalledWith(
      'id, email, first_name, last_name, display_name, role, password_configured, reader_step, theme_pref',
    );

    await expect(requireAdmin()).rejects.toThrow('NEXT_REDIRECT:/');

    profileRow.role = 'admin';
    const adminResult = await requireAdmin();
    expect(adminResult.user.id).toBe(USER_ID);
  });
});

describe('Query payload diet & pagination', () => {
  it('loadTodayScreenData and loadSaintsLibraryData omit background from bulk saints select and fall back only when hero.teaser is blank', async () => {
    const withTeaser = createTodayMockSupabase({ heroTeaser: 'Guardian of the Holy Family.' });
    const withTeaserData = await loadTodayScreenData(
      withTeaser.supabase,
      USER_ID,
      { year: 2026, month: 3, day: 19 },
      9,
    );

    expect(withTeaser.saintSelectCalls).toHaveLength(1);
    expect(withTeaser.saintSelectCalls[0]).not.toContain('background');
    expect(withTeaserData.hero?.teaser).toBe('Guardian of the Holy Family.');

    const withoutTeaser = createTodayMockSupabase({
      heroTeaser: null,
      heroBackground: 'Joseph worked silently as a carpenter in Nazareth.',
    });
    const withoutTeaserData = await loadTodayScreenData(
      withoutTeaser.supabase,
      USER_ID,
      { year: 2026, month: 3, day: 19 },
      9,
    );

    expect(withoutTeaser.saintSelectCalls).toEqual([
      expect.not.stringContaining('background'),
      expect.stringContaining('background'),
    ]);
    expect(withoutTeaserData.hero?.teaser).toBe(
      'Joseph worked silently as a carpenter in Nazareth.',
    );

    const librarySelects: string[] = [];
    const librarySupabase = {
      from: vi.fn((table: string) => {
        if (table === 'saints') {
          return {
            select: vi.fn((columns: string) => {
              librarySelects.push(columns);
              return {
                eq: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      order: vi.fn().mockResolvedValue({ data: [], error: null }),
                    }),
                  }),
                }),
              };
            }),
          };
        }
        if (table === 'user_favourites') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    } as unknown as SupabaseClient<Database>;

    await loadSaintsLibraryData(librarySupabase, USER_ID);
    expect(librarySelects).toHaveLength(1);
    expect(librarySelects[0]).not.toContain('background');
  });

  it('loadPrayersHubData drops duplicated saint columns, paginates saint_prayers past 1,000 rows, and joins via publishedSaintsById', async () => {
    const saintPrayersSelects: string[] = [];
    const saintNovenasSelects: string[] = [];
    const rangeCalls: Array<[number, number]> = [];

    const allSaintPrayers = Array.from({ length: 1050 }, (_, index) => ({
      id: `sp-${index + 1}`,
      saint_id: index === 1049 ? 'unpublished-saint-id' : SAINT_1_ID,
      slug: `prayer-${String(index + 1).padStart(4, '0')}`,
      title: `Saint Prayer ${index + 1}`,
      kind: 'Traditional',
      note: null,
      sort_order: index + 1,
      saints: { status: index === 1049 ? ('draft' as const) : ('published' as const) },
    }));

    const hubSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'daily_prayers') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === 'saints') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({
                      data: [
                        {
                          id: SAINT_1_ID,
                          slug: 'joseph',
                          name: 'Saint Joseph',
                          feast_month: 3,
                          feast_day: 19,
                          portrait_path: null,
                          portrait_alt: 'Portrait of Saint Joseph',
                          portrait_pos_x: 50,
                          portrait_pos_y: 20,
                          tint_primary: '#0a2a59',
                          tint_secondary: '#1c4478',
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'saint_prayers') {
          return {
            select: vi.fn((columns: string) => {
              saintPrayersSelects.push(columns);
              return {
                eq: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      order: vi.fn().mockReturnValue({
                        range: vi.fn((from: number, to: number) => {
                          rangeCalls.push([from, to]);
                          return Promise.resolve({
                            data: allSaintPrayers.slice(from, to + 1),
                            error: null,
                          });
                        }),
                      }),
                    }),
                  }),
                }),
              };
            }),
          };
        }
        if (table === 'saint_novenas') {
          return {
            select: vi.fn((columns: string) => {
              saintNovenasSelects.push(columns);
              return {
                eq: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: 'sn-1',
                      saint_id: SAINT_1_ID,
                      title: 'Novena to Saint Joseph',
                      when_prayed: 'Before March 19',
                      saints: { status: 'published' },
                    },
                    {
                      id: 'sn-draft',
                      saint_id: 'unpublished-saint-id',
                      title: 'Hidden Novena',
                      when_prayed: null,
                      saints: { status: 'draft' },
                    },
                  ],
                  error: null,
                }),
              };
            }),
          };
        }
        if (table === 'user_novena_progress' || table === 'user_standalone_novena_progress') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === 'standalone_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    } as unknown as SupabaseClient<Database>;

    const hubData = await loadPrayersHubData(hubSupabase, USER_ID, {
      year: 2026,
      month: 3,
      day: 19,
    });

    expect(saintPrayersSelects).toEqual([
      'id, saint_id, slug, title, kind, note, sort_order, saints!inner(status)',
      'id, saint_id, slug, title, kind, note, sort_order, saints!inner(status)',
    ]);
    expect(saintNovenasSelects).toEqual(['id, saint_id, title, when_prayed, saints!inner(status)']);
    expect(rangeCalls).toEqual([
      [0, 999],
      [1000, 1999],
    ]);

    expect(hubData.saintNovenas).toHaveLength(1);
    expect(hubData.saintNovenas[0].saint).toMatchObject({
      id: SAINT_1_ID,
      slug: 'joseph',
      name: 'Saint Joseph',
    });
    expect(hubData.saintPrayerGroups).toHaveLength(1);
    expect(hubData.saintPrayerGroups[0].saint.slug).toBe('joseph');
    expect(hubData.saintPrayerGroups[0].prayers).toHaveLength(1049);
  });
});

describe('Link prefetch behavior', () => {
  beforeEach(() => {
    mockCreateServerSupabaseClient.mockReset();
    mockCookies.mockReset();
    mockUsePathname.mockReset().mockReturnValue('/');
  });

  afterEach(() => {
    cleanup();
  });

  it('sets prefetch={false} on high-cardinality list links while keeping default prefetching on TabBar and Today hero card', async () => {
    const librarySaints: SaintLibraryItem[] = [
      {
        id: SAINT_1_ID,
        slug: 'joseph',
        name: 'Saint Joseph',
        subtitle: 'Foster-father of Jesus',
        feast_month: 3,
        feast_day: 19,
        rank: 'Solemnity',
        patron_of: ['Workers'],
        teaser: 'Guardian of the Holy Family.',
        portrait_path: null,
        portrait_alt: 'Portrait of Saint Joseph',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      },
    ];

    render(
      <SaintsLibraryClient
        saints={librarySaints}
        favouriteSaintIds={[]}
        activeDate={{ year: 2026, month: 3, day: 19 }}
      />,
    );
    expect(screen.getByRole('link', { name: /Saint Joseph/i })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
    cleanup();

    const hubData: PrayersHubData = {
      dailyPrayers: [
        {
          id: 'dp-1',
          slug: 'morning-offering',
          title: 'Morning Offering',
          category: 'morning',
          kind: 'Morning',
          note: null,
          sort_order: 1,
        },
      ],
      activeNovenas: [],
      standaloneNovenas: [
        {
          id: 'sn-standalone-1',
          slug: 'sacred-heart',
          title: 'Sacred Heart Novena',
          subtitle: 'General Devotion',
          whenPrayed: null,
          sortOrder: 1,
          completedDays: Array.from({ length: 9 }, () => false),
          completedCount: 0,
          nextDay: 1,
          hasIntention: false,
        },
      ],
      saintNovenas: [
        {
          id: 'sn-saint-1',
          saintId: SAINT_1_ID,
          title: 'Novena to Saint Joseph',
          whenPrayed: 'Before March 19',
          saint: {
            id: SAINT_1_ID,
            slug: 'joseph',
            name: 'Saint Joseph',
            feast_month: 3,
            feast_day: 19,
            portrait_path: null,
            portrait_alt: 'Portrait of Saint Joseph',
            portrait_pos_x: 50,
            portrait_pos_y: 20,
            tint_primary: '#0a2a59',
            tint_secondary: '#1c4478',
          },
          isSaintOfTheDay: true,
          completedDays: Array.from({ length: 9 }, () => false),
          completedCount: 0,
          nextDay: 1,
          hasIntention: false,
        },
      ],
      saintPrayerGroups: [
        {
          saint: {
            id: SAINT_1_ID,
            slug: 'joseph',
            name: 'Saint Joseph',
            feast_month: 3,
            feast_day: 19,
            portrait_path: null,
            portrait_alt: 'Portrait of Saint Joseph',
            portrait_pos_x: 50,
            portrait_pos_y: 20,
            tint_primary: '#0a2a59',
            tint_secondary: '#1c4478',
          },
          isSaintOfTheDay: true,
          prayers: [
            {
              id: 'sp-1',
              saint_id: SAINT_1_ID,
              slug: 'memorare',
              title: 'Memorare to Saint Joseph',
              kind: 'Traditional',
              note: null,
              sort_order: 1,
            },
          ],
        },
      ],
      todaySaintId: SAINT_1_ID,
    };

    render(<PrayersHubClient data={hubData} initialTab="daily" />);
    expect(screen.getByRole('link', { name: /Morning Offering/i })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Novenas' }));
    expect(screen.getByRole('link', { name: /Sacred Heart Novena/i })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
    expect(screen.getByRole('link', { name: /Novena to Saint Joseph/i })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Saint Prayers' }));
    expect(screen.getByRole('link', { name: /Memorare to Saint Joseph/i })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
    expect(screen.getByRole('link', { name: /All Saint Joseph prayers/i })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
    cleanup();

    render(
      <ul>
        <FavouriteSaintCard
          item={{
            saint: {
              id: SAINT_1_ID,
              slug: 'joseph',
              name: 'Saint Joseph',
              subtitle: 'Foster-father of Jesus',
              feast_month: 3,
              feast_day: 19,
              rank: 'Solemnity',
              teaser: 'Guardian of the Holy Family.',
              portrait_path: null,
              portrait_alt: 'Portrait of Saint Joseph',
              portrait_pos_x: 50,
              portrait_pos_y: 20,
              tint_primary: '#0a2a59',
              tint_secondary: '#1c4478',
            },
            daysUntil: 5,
            hasPrayersOrNovena: true,
            createdAt: '2026-03-14T08:00:00Z',
          }}
        />
      </ul>,
    );
    expect(screen.getByRole('link', { name: /Saint Joseph/i })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
    expect(screen.getByRole('link', { name: 'Read story' })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
    expect(screen.getByRole('link', { name: 'Pray' })).toHaveAttribute('data-prefetch', 'false');
    cleanup();

    const adminSaints: AdminSaintListItem[] = [
      {
        id: SAINT_1_ID,
        slug: 'joseph',
        name: 'Saint Joseph',
        subtitle: 'Foster-father of Jesus',
        feast_month: 3,
        feast_day: 19,
        rank: 'Solemnity',
        patron_of: ['Workers'],
        status: 'published',
        published_at: '2026-03-01T00:00:00Z',
        portrait_path: null,
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
        updated_at: '2026-03-01T00:00:00Z',
        prayerCount: 1,
        hasNovena: true,
      },
    ];
    render(<AdminSaintsListClient saints={adminSaints} />);
    expect(screen.getByRole('link', { name: 'View' })).toHaveAttribute('data-prefetch', 'false');
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('data-prefetch', 'false');
    cleanup();

    render(<TabBar favouriteCount={2} />);
    for (const tabLabel of ['Today', 'Saints', 'Prayers', /Favourites/i]) {
      expect(screen.getByRole('link', { name: tabLabel })).toHaveAttribute(
        'data-prefetch',
        'default',
      );
    }
    cleanup();

    const todayMock = createTodayMockSupabase({ heroTeaser: 'Guardian of the Holy Family.' });
    mockCreateServerSupabaseClient.mockResolvedValue(todayMock.supabase);
    mockCookies.mockResolvedValue({ get: () => undefined });
    const { default: TodayPage } = await import('@/app/(reader)/(today)/page');
    const todayElement = await TodayPage({
      searchParams: Promise.resolve({ date: '2026-03-19' }),
    });
    render(todayElement);

    const heroLink = screen.getByRole('link', { name: /Saint of the Day: Saint Joseph/i });
    expect(heroLink).toHaveAttribute('data-prefetch', 'default');

    const upcomingRegion = screen.getByRole('region', { name: 'Upcoming feast days' });
    expect(within(upcomingRegion).getByRole('link', { name: /Saint Cuthbert/i })).toHaveAttribute(
      'data-prefetch',
      'false',
    );
  });
});
