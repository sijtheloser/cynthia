import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FavouriteButton, FavouriteSaintCard } from '@/components/reader/FavouriteButton';
import { NovenaTracker } from '@/components/reader/NovenaTracker';
import { getReaderStepStorageKey } from '@/lib/offline/purge';
import {
  buildStandaloneNovenaOgMetadata,
  loadFavouritesPageData,
  loadPublicStandaloneNovenaOgPreview,
  type FavouriteSaintItem,
} from '@/lib/saints/novena-queries';
import type { Database } from '@/lib/supabase/database.types';

const mockRouterRefresh = vi.fn();
const mockRevalidatePath = vi.fn();
const mockRequireUser = vi.fn();

const mockToggleFavouriteAction = vi.fn();
const mockToggleNovenaDayAction = vi.fn();
const mockSaveNovenaIntentionAction = vi.fn();
const mockResetNovenaDaysAction = vi.fn();
const mockRemoveNovenaAction = vi.fn();
const mockToggleStandaloneNovenaDayAction = vi.fn();
const mockSaveStandaloneNovenaIntentionAction = vi.fn();
const mockResetStandaloneNovenaDaysAction = vi.fn();
const mockRemoveStandaloneNovenaAction = vi.fn();
const mockUpdateNovenaReaderStepAction = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRouterRefresh,
  }),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('@/lib/auth/guards', () => ({
  requireUser: () => mockRequireUser(),
}));

vi.mock('@/lib/saints/user-actions', () => ({
  toggleFavouriteAction: (...args: unknown[]) => mockToggleFavouriteAction(...args),
  toggleNovenaDayAction: (...args: unknown[]) => mockToggleNovenaDayAction(...args),
  saveNovenaIntentionAction: (...args: unknown[]) => mockSaveNovenaIntentionAction(...args),
  resetNovenaDaysAction: (...args: unknown[]) => mockResetNovenaDaysAction(...args),
  removeNovenaAction: (...args: unknown[]) => mockRemoveNovenaAction(...args),
  toggleStandaloneNovenaDayAction: (...args: unknown[]) =>
    mockToggleStandaloneNovenaDayAction(...args),
  saveStandaloneNovenaIntentionAction: (...args: unknown[]) =>
    mockSaveStandaloneNovenaIntentionAction(...args),
  resetStandaloneNovenaDaysAction: (...args: unknown[]) =>
    mockResetStandaloneNovenaDaysAction(...args),
  removeStandaloneNovenaAction: (...args: unknown[]) => mockRemoveStandaloneNovenaAction(...args),
  updateNovenaReaderStepAction: (...args: unknown[]) => mockUpdateNovenaReaderStepAction(...args),
}));

const SAINT_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function createNovenaFixture() {
  return {
    saint: {
      id: SAINT_ID,
      slug: 'joseph',
      name: 'Saint Joseph',
      subtitle: 'Husband of the Blessed Virgin Mary',
      feast_month: 3,
      feast_day: 19,
    },
    novena: {
      id: 'novena-1',
      title: 'Novena to Saint Joseph',
      when_prayed: 'Traditionally prayed March 10–18, or any nine days.',
      opening: [
        'Saint Joseph, guardian of the Redeemer, I come to you with trust.',
        '(Mention your intention.)',
        'Teach me to do the Father’s will as you did. Amen.',
      ],
      closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
      invocation: 'Saint Joseph, pray for us.',
      days: Array.from({ length: 9 }, (_, index) => ({
        theme: `Day ${index + 1} Theme`,
        text: `Reflection text for day ${index + 1}.`,
      })),
    },
  };
}

function createFavouriteItemFixture(overrides: Partial<FavouriteSaintItem> = {}): FavouriteSaintItem {
  return {
    saint: {
      id: SAINT_ID,
      slug: 'joseph',
      name: 'Saint Joseph',
      subtitle: 'Foster-father of Jesus',
      feast_month: 3,
      feast_day: 19,
      rank: 'Solemnity',
      teaser: 'The quiet carpenter of Nazareth.',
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
    ...overrides,
  };
}

describe('NovenaTracker', () => {
  beforeEach(() => {
    mockRouterRefresh.mockReset();
    mockToggleNovenaDayAction.mockReset().mockResolvedValue({
      ok: true,
      completedDays: [true, true, true, false, false, false, false, false, false],
    });
    mockSaveNovenaIntentionAction.mockReset().mockResolvedValue({
      ok: true,
      intention: 'For my family',
    });
    mockResetNovenaDaysAction.mockReset().mockResolvedValue({
      ok: true,
      completedDays: Array.from({ length: 9 }, () => false),
      intention: 'For my family',
    });
    mockRemoveNovenaAction.mockReset().mockResolvedValue({ ok: true });
    mockToggleStandaloneNovenaDayAction.mockReset().mockResolvedValue({
      ok: true,
      completedDays: [true, false, false, false, false, false, false, false, false],
    });
    mockSaveStandaloneNovenaIntentionAction.mockReset().mockResolvedValue({
      ok: true,
      intention: 'For peace in the world',
    });
    mockResetStandaloneNovenaDaysAction.mockReset().mockResolvedValue({
      ok: true,
      completedDays: Array.from({ length: 9 }, () => false),
      intention: 'For peace in the world',
    });
    mockRemoveStandaloneNovenaAction.mockReset().mockResolvedValue({ ok: true });
    mockUpdateNovenaReaderStepAction.mockReset().mockResolvedValue({ ok: true, readerStep: 2 });

    vi.stubGlobal('localStorage', {
      length: 0,
      key: () => null,
      removeItem: vi.fn(),
      setItem: vi.fn(),
      getItem: () => null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty('--reader-scale');
  });

  it('renders 9 day buttons >= 44x44px inside the responsive 5+4 / 3x3 container with accessible labels', () => {
    const fixture = createNovenaFixture();
    render(
      <NovenaTracker
        userId={USER_ID}
        saint={fixture.saint}
        novena={fixture.novena}
        initialCompletedDays={[true, true, false, false, false, false, false, false, false]}
        initialIntention={null}
        initialHasProgressRow
        initialReaderStep={1}
      />,
    );

    const grid = screen.getByRole('group', { name: 'Novena days' });
    expect(grid).toHaveClass('max-w-[172px]', 'flex-wrap', 'min-[360px]:max-w-[288px]');

    const dayButtons = within(grid).getAllByRole('button');
    expect(dayButtons).toHaveLength(9);

    dayButtons.forEach((button, index) => {
      expect(button).toHaveClass('h-12', 'w-12', 'min-h-[44px]', 'min-w-[44px]');
      const expectedName = index < 2 ? `Day ${index + 1}, prayed` : `Day ${index + 1}`;
      expect(button).toHaveAccessibleName(expectedName);
    });

    // Initial active day is the first unprayed day (Day 3)
    expect(dayButtons[2]).toHaveAttribute('aria-pressed', 'true');
    expect(dayButtons[0]).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('2 of 9 days prayed')).toBeInTheDocument();
  });

  it('keeps "Pray one Our Father, one Hail Mary and one Glory Be." as normal text while styling parenthetical rubrics', () => {
    const fixture = createNovenaFixture();
    const { container } = render(
      <NovenaTracker
        userId={USER_ID}
        saint={fixture.saint}
        novena={fixture.novena}
        initialCompletedDays={Array.from({ length: 9 }, () => false)}
        initialIntention={null}
        initialHasProgressRow={false}
        initialReaderStep={1}
      />,
    );

    const closingLine = screen.getByText('Pray one Our Father, one Hail Mary and one Glory Be.');
    expect(closingLine).not.toHaveClass('rubric');

    const parentheticalLine = screen.getByText('(Mention your intention.)');
    expect(parentheticalLine).toHaveClass('rubric');
    expect(container.querySelectorAll('.prayer-text p.rubric')).toHaveLength(1);
  });

  it('Reset days clears completed days to 0/9 while preserving the private intention', async () => {
    const fixture = createNovenaFixture();
    render(
      <NovenaTracker
        userId={USER_ID}
        saint={fixture.saint}
        novena={fixture.novena}
        initialCompletedDays={[true, true, true, false, false, false, false, false, false]}
        initialIntention="For my family"
        initialHasProgressRow
        initialReaderStep={1}
      />,
    );

    const textarea = screen.getByLabelText('Your private intention') as HTMLTextAreaElement;
    expect(textarea.value).toBe('For my family');
    expect(screen.getByText('3 of 9 days prayed')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset days' }));

    await waitFor(() => {
      expect(mockResetNovenaDaysAction).toHaveBeenCalledWith({
        saintId: SAINT_ID,
        saintSlug: 'joseph',
      });
    });

    expect(screen.getByText('0 of 9 days prayed')).toBeInTheDocument();
    expect(textarea.value).toBe('For my family');
    expect(screen.getByRole('button', { name: 'Day 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(mockRouterRefresh).not.toHaveBeenCalled();
  });

  it('Remove novena deletes progress and clears both completed days and private intention', async () => {
    const fixture = createNovenaFixture();
    render(
      <NovenaTracker
        userId={USER_ID}
        saint={fixture.saint}
        novena={fixture.novena}
        initialCompletedDays={Array.from({ length: 9 }, () => true)}
        initialIntention="For healing and peace"
        initialHasProgressRow
        initialReaderStep={1}
      />,
    );

    expect(
      screen.getByText('Novena complete · You prayed all nine days with Saint Joseph.'),
    ).toBeInTheDocument();
    const textarea = screen.getByLabelText('Your private intention') as HTMLTextAreaElement;
    expect(textarea.value).toBe('For healing and peace');

    fireEvent.click(screen.getByRole('button', { name: 'Remove novena' }));

    await waitFor(() => {
      expect(mockRemoveNovenaAction).toHaveBeenCalledWith({
        saintId: SAINT_ID,
        saintSlug: 'joseph',
      });
    });

    expect(screen.getByText('0 of 9 days prayed')).toBeInTheDocument();
    expect(textarea.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Reset days' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove novena' })).not.toBeInTheDocument();
    expect(mockRouterRefresh).not.toHaveBeenCalled();
  });

  it('adjusts reader text scale, persists to localStorage, and updates via Server Action', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', {
      length: 0,
      key: () => null,
      removeItem: vi.fn(),
      setItem,
      getItem: () => null,
    });

    const fixture = createNovenaFixture();
    render(
      <NovenaTracker
        userId={USER_ID}
        saint={fixture.saint}
        novena={fixture.novena}
        initialCompletedDays={Array.from({ length: 9 }, () => false)}
        initialIntention={null}
        initialHasProgressRow={false}
        initialReaderStep={1}
      />,
    );

    const largerBtn = screen.getByRole('button', { name: 'Larger text' });
    expect(largerBtn).toHaveClass('h-11', 'w-11', 'min-h-[44px]', 'min-w-[44px]');
    fireEvent.click(largerBtn);

    await waitFor(() => {
      expect(mockUpdateNovenaReaderStepAction).toHaveBeenCalledWith({ readerStep: 2 });
    });
    expect(document.documentElement.style.getPropertyValue('--reader-scale')).toBe('1.15');
    expect(setItem).toHaveBeenCalledWith(getReaderStepStorageKey(USER_ID), '2');
  });

  it('supports standalone novena target actions, back link, reset days preserving intention, and remove', async () => {
    const standaloneNovenaId = '33333333-3333-4333-8333-333333333333';
    const fixture = createNovenaFixture();

    render(
      <NovenaTracker
        userId={USER_ID}
        target={{
          kind: 'standalone',
          novenaId: standaloneNovenaId,
          novenaSlug: 'sacred-heart',
          subtitle: 'Devotion to the Heart of Christ',
        }}
        novena={{
          ...fixture.novena,
          id: standaloneNovenaId,
          title: 'Novena to the Sacred Heart of Jesus',
        }}
        initialCompletedDays={[true, false, false, false, false, false, false, false, false]}
        initialIntention="For peace in the world"
        initialHasProgressRow
        initialReaderStep={1}
      />,
    );

    expect(screen.getByRole('link', { name: 'Back to Novenas' })).toHaveAttribute(
      'href',
      '/prayers?tab=novenas',
    );
    expect(screen.getByText('Devotion to the Heart of Christ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'I prayed day 2' }));
    await waitFor(() => {
      expect(mockToggleStandaloneNovenaDayAction).toHaveBeenCalledWith({
        novenaId: standaloneNovenaId,
        novenaSlug: 'sacred-heart',
        dayIndex: 1,
        completed: true,
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset days' }));
    await waitFor(() => {
      expect(mockResetStandaloneNovenaDaysAction).toHaveBeenCalledWith({
        novenaId: standaloneNovenaId,
        novenaSlug: 'sacred-heart',
      });
    });
    expect((screen.getByLabelText('Your private intention') as HTMLTextAreaElement).value).toBe(
      'For peace in the world',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove novena' }));
    await waitFor(() => {
      expect(mockRemoveStandaloneNovenaAction).toHaveBeenCalledWith({
        novenaId: standaloneNovenaId,
        novenaSlug: 'sacred-heart',
      });
    });
  });
});

describe('FavouriteButton and FavouriteSaintCard', () => {
  beforeEach(() => {
    mockRouterRefresh.mockReset();
    mockToggleFavouriteAction.mockReset().mockResolvedValue({ ok: true, saved: false });
  });

  afterEach(() => {
    cleanup();
  });

  it('calls toggleFavouriteAction without redundant router.refresh(), updates optimistically, and rolls back on failure', async () => {
    render(
      <FavouriteButton
        saintId={SAINT_ID}
        saintSlug="joseph"
        saintName="Saint Joseph"
        initialSaved
      />,
    );

    const button = screen.getByRole('button', { name: 'Remove Saint Joseph from favourites' });
    expect(button).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    expect(button).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(button);

    await waitFor(() => {
      expect(mockToggleFavouriteAction).toHaveBeenCalledWith({
        saintId: SAINT_ID,
        saintSlug: 'joseph',
      });
    });
    expect(mockRouterRefresh).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save Saint Joseph to favourites' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    mockToggleFavouriteAction.mockResolvedValueOnce({ ok: false, error: 'Could not update.' });
    fireEvent.click(screen.getByRole('button', { name: 'Save Saint Joseph to favourites' }));

    await waitFor(() => {
      expect(mockToggleFavouriteAction).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole('button', { name: 'Save Saint Joseph to favourites' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(mockRouterRefresh).not.toHaveBeenCalled();
  });

  it('omits Pray link when hasPrayersOrNovena is false and renders it when true', () => {
    const withPrayers = createFavouriteItemFixture({ hasPrayersOrNovena: true });
    const withoutPrayers = createFavouriteItemFixture({ hasPrayersOrNovena: false });

    const { rerender } = render(
      <ul>
        <FavouriteSaintCard item={withoutPrayers} />
      </ul>,
    );

    expect(screen.getByRole('link', { name: 'Read story' })).toHaveAttribute('href', '/saints/joseph');
    expect(screen.queryByRole('link', { name: 'Pray' })).not.toBeInTheDocument();

    rerender(
      <ul>
        <FavouriteSaintCard item={withPrayers} />
      </ul>,
    );

    expect(screen.getByRole('link', { name: 'Read story' })).toHaveAttribute('href', '/saints/joseph');
    expect(screen.getByRole('link', { name: 'Pray' })).toHaveAttribute('href', '/saints/joseph/prayers');
  });
});

describe('user-actions reset/remove invariants and loadFavouritesPageData', () => {
  beforeEach(() => {
    mockRevalidatePath.mockReset();
    mockRequireUser.mockReset();
  });

  it('resetNovenaDaysAction updates only completed_days and completed_at without overwriting intention', async () => {
    const updateSpy = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    });

    const mockSupabase = {
      from: vi.fn((table: string) => {
        expect(table).toBe('user_novena_progress');
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { intention: 'Keep this private intention' },
                  error: null,
                }),
              }),
            }),
          }),
          update: updateSpy,
        };
      }),
    };

    mockRequireUser.mockResolvedValue({
      supabase: mockSupabase,
      user: { id: USER_ID },
    });

    const actualActions = await vi.importActual<typeof import('@/lib/saints/user-actions')>(
      '@/lib/saints/user-actions',
    );
    const result = await actualActions.resetNovenaDaysAction({
      saintId: SAINT_ID,
      saintSlug: 'joseph',
    });

    expect(updateSpy).toHaveBeenCalledWith({
      completed_days: Array.from({ length: 9 }, () => false),
      completed_at: null,
    });
    expect(result).toEqual({
      ok: true,
      completedDays: Array.from({ length: 9 }, () => false),
      intention: 'Keep this private intention',
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/saints/joseph/novena');
  });

  it('loadFavouritesPageData computes hasPrayersOrNovena per saved saint and skips saints table query when favourites exist', async () => {
    const saintNoPrayersId = '22222222-2222-4222-8222-222222222222';
    const fromMock = vi.fn((table: string) => {
      if (table === 'user_favourites') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    {
                      saint_id: SAINT_ID,
                      created_at: '2026-03-14T08:00:00Z',
                      saints: {
                        ...createFavouriteItemFixture().saint,
                        status: 'published',
                      },
                    },
                    {
                      saint_id: saintNoPrayersId,
                      created_at: '2026-03-13T08:00:00Z',
                      saints: {
                        ...createFavouriteItemFixture().saint,
                        id: saintNoPrayersId,
                        slug: 'cuthbert',
                        name: 'Saint Cuthbert',
                        feast_month: 3,
                        feast_day: 20,
                        status: 'published',
                      },
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }

      if (table === 'saint_prayers') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    range: vi.fn().mockResolvedValue({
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
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      }

      if (table === 'saint_novenas') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [],
              error: null,
            }),
          }),
        };
      }

      throw new Error(`Unexpected table ${table}`);
    });
    const mockSupabase = {
      from: fromMock,
    } as unknown as SupabaseClient<Database>;

    const data = await loadFavouritesPageData(mockSupabase, USER_ID, {
      year: 2026,
      month: 3,
      day: 19,
    });

    expect(data.todaySaint).toBeNull();
    expect(fromMock).not.toHaveBeenCalledWith('saints');
    expect(data.items).toHaveLength(2);
    expect(data.items[0].saint.slug).toBe('joseph');
    expect(data.items[0].hasPrayersOrNovena).toBe(true);
    expect(data.items[1].saint.slug).toBe('cuthbert');
    expect(data.items[1].hasPrayersOrNovena).toBe(false);
  });

  it('loadFavouritesPageData queries saints for todaySaint and skips saint_prayers/saint_novenas when favourites are empty', async () => {
    const fromMock = vi.fn((table: string) => {
      if (table === 'user_favourites') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [],
                  error: null,
                }),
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
                        id: SAINT_ID,
                        slug: 'joseph',
                        name: 'Saint Joseph',
                        feast_month: 3,
                        feast_day: 19,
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

      throw new Error(`Unexpected table ${table}`);
    });
    const mockSupabase = {
      from: fromMock,
    } as unknown as SupabaseClient<Database>;

    const data = await loadFavouritesPageData(mockSupabase, USER_ID, {
      year: 2026,
      month: 3,
      day: 19,
    });

    expect(data.items).toEqual([]);
    expect(data.todaySaint?.slug).toBe('joseph');
    expect(fromMock).toHaveBeenCalledWith('saints');
    expect(fromMock).not.toHaveBeenCalledWith('saint_prayers');
    expect(fromMock).not.toHaveBeenCalledWith('saint_novenas');
  });

  it('loadPublicStandaloneNovenaOgPreview & buildStandaloneNovenaOgMetadata handle published and draft/missing slugs safely', async () => {
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: [
          {
            slug: 'sacred-heart',
            title: 'Novena to the Sacred Heart of Jesus',
            subtitle: 'Devotion to the Heart of Christ',
            when_prayed: 'Any nine days.',
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [],
        error: null,
      });
    const fakeSupabase = { rpc: rpcMock } as unknown as SupabaseClient<Database>;

    const publishedPreview = await loadPublicStandaloneNovenaOgPreview(fakeSupabase, 'sacred-heart');
    expect(rpcMock).toHaveBeenCalledWith('get_standalone_novena_og_preview', {
      p_slug: 'sacred-heart',
    });
    const publishedMeta = buildStandaloneNovenaOgMetadata(publishedPreview, 'sacred-heart');
    expect(publishedMeta.title).toBe('Novena to the Sacred Heart of Jesus');
    expect(publishedMeta.openGraph).toMatchObject({
      title: 'Novena to the Sacred Heart of Jesus · SAINTLY',
      type: 'article',
    });

    const missingPreview = await loadPublicStandaloneNovenaOgPreview(fakeSupabase, 'draft-secret');
    expect(missingPreview).toBeNull();
    const missingMeta = buildStandaloneNovenaOgMetadata(missingPreview, 'draft-secret');
    expect(missingMeta.robots).toEqual({ index: false });
    expect(missingMeta.title).toBe('SAINTLY');
    expect(String(missingMeta.description)).not.toContain('draft-secret');
  });
});
