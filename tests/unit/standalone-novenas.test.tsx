import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NovenaTracker } from '@/components/reader/NovenaTracker';
import {
  applyQueuedMutationsToPack,
  type OfflinePackPayload,
  type OfflineQueuedMutation,
} from '@/lib/offline/idb';
import { DEFAULT_NOVENA_CLOSING } from '@/lib/saints/schemas';
import {
  SaveStandaloneNovenaInputSchema,
  StandaloneNovenaDraftSchema,
  StandaloneNovenaPublishSchema,
} from '@/lib/saints/standalone-novena-schemas';

const mockRouterRefresh = vi.fn();
const mockGetCurrentUser = vi.fn();
const mockCreateServerSupabaseClient = vi.fn();
const mockLoadPublicStandaloneNovenaOgPreview = vi.fn();
const mockLoadStandaloneNovenaPageData = vi.fn();
const mockToggleStandaloneNovenaDayAction = vi.fn();
const mockSaveStandaloneNovenaIntentionAction = vi.fn();
const mockResetStandaloneNovenaDaysAction = vi.fn();
const mockRemoveStandaloneNovenaAction = vi.fn();
const mockUpdateNovenaReaderStepAction = vi.fn();
const mockEnqueueOfflineMutation = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRouterRefresh,
  }),
  notFound: vi.fn(),
}));

vi.mock('@/lib/auth/guards', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

vi.mock('@/lib/saints/novena-queries', async () => {
  const actual = await vi.importActual<typeof import('@/lib/saints/novena-queries')>(
    '@/lib/saints/novena-queries',
  );
  return {
    ...actual,
    loadPublicStandaloneNovenaOgPreview: (...args: unknown[]) =>
      mockLoadPublicStandaloneNovenaOgPreview(...args),
    loadStandaloneNovenaPageData: (...args: unknown[]) =>
      mockLoadStandaloneNovenaPageData(...args),
  };
});

vi.mock('@/lib/saints/user-actions', () => ({
  toggleNovenaDayAction: vi.fn(),
  saveNovenaIntentionAction: vi.fn(),
  resetNovenaDaysAction: vi.fn(),
  removeNovenaAction: vi.fn(),
  toggleStandaloneNovenaDayAction: (...args: unknown[]) =>
    mockToggleStandaloneNovenaDayAction(...args),
  saveStandaloneNovenaIntentionAction: (...args: unknown[]) =>
    mockSaveStandaloneNovenaIntentionAction(...args),
  resetStandaloneNovenaDaysAction: (...args: unknown[]) =>
    mockResetStandaloneNovenaDaysAction(...args),
  removeStandaloneNovenaAction: (...args: unknown[]) =>
    mockRemoveStandaloneNovenaAction(...args),
  updateNovenaReaderStepAction: (...args: unknown[]) =>
    mockUpdateNovenaReaderStepAction(...args),
}));

vi.mock('@/lib/offline/idb', async () => {
  const actual = await vi.importActual<typeof import('@/lib/offline/idb')>('@/lib/offline/idb');
  return {
    ...actual,
    enqueueOfflineMutation: (...args: unknown[]) => mockEnqueueOfflineMutation(...args),
  };
});

const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOVENA_ID = '55555555-5555-4555-8555-555555555555';
const SAINT_ID = '11111111-1111-4111-8111-111111111111';

function createValidStandaloneDays() {
  return Array.from({ length: 9 }, (_, index) => ({
    theme: `Day ${index + 1} Theme`,
    text: `Reflection paragraph for day ${index + 1}.`,
  }));
}

function setNavigatorOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

describe('Standalone novena Zod schemas', () => {
  it('validates partial drafts and enforces complete opening, closing, invocation, and 9 non-blank days on publish', () => {
    const validDraft = StandaloneNovenaDraftSchema.safeParse({
      slug: 'divine-mercy',
      title: 'Novena to Divine Mercy',
      status: 'draft',
      opening: ['  Jesus, I trust in You.  ', ''],
      days: [{ theme: 'Day 1', text: '' }],
    });

    expect(validDraft.success).toBe(true);
    if (validDraft.success) {
      expect(validDraft.data.opening).toEqual(['Jesus, I trust in You.']);
      expect(validDraft.data.closing).toEqual([DEFAULT_NOVENA_CLOSING]);
      expect(validDraft.data.days).toEqual([{ theme: 'Day 1', text: '' }]);
    }

    const tooManyDraftDays = StandaloneNovenaDraftSchema.safeParse({
      slug: 'divine-mercy',
      title: 'Novena to Divine Mercy',
      status: 'draft',
      days: Array.from({ length: 10 }, () => ({ theme: 'Extra', text: 'Too many days' })),
    });
    expect(tooManyDraftDays.success).toBe(false);

    const validPublish = SaveStandaloneNovenaInputSchema.safeParse({
      slug: 'sacred-heart-of-jesus',
      title: 'Novena to the Sacred Heart of Jesus',
      subtitle: 'Confidence in the merciful heart of Christ',
      whenPrayed: 'Any nine days.',
      sortOrder: 1,
      status: 'published',
      opening: ['O my Jesus, behold I knock, I seek, and I ask.'],
      closing: [DEFAULT_NOVENA_CLOSING],
      invocation: 'Sacred Heart of Jesus, I place all my trust in you.',
      days: createValidStandaloneDays(),
    });
    expect(validPublish.success).toBe(true);

    const eightDaysPublish = StandaloneNovenaPublishSchema.safeParse({
      slug: 'sacred-heart-of-jesus',
      title: 'Novena to the Sacred Heart of Jesus',
      status: 'published',
      opening: ['Opening prayer.'],
      closing: [DEFAULT_NOVENA_CLOSING],
      invocation: 'Sacred Heart of Jesus, have mercy on us.',
      days: createValidStandaloneDays().slice(0, 8),
    });
    expect(eightDaysPublish.success).toBe(false);

    const blankThemeDays = createValidStandaloneDays();
    blankThemeDays[3] = { theme: '   ', text: 'Valid reflection' };
    const blankThemePublish = SaveStandaloneNovenaInputSchema.safeParse({
      slug: 'sacred-heart-of-jesus',
      title: 'Novena to the Sacred Heart of Jesus',
      status: 'published',
      opening: ['Opening prayer.'],
      closing: [DEFAULT_NOVENA_CLOSING],
      invocation: 'Sacred Heart of Jesus, have mercy on us.',
      days: blankThemeDays,
    });
    expect(blankThemePublish.success).toBe(false);

    const blankTextDays = createValidStandaloneDays();
    blankTextDays[4] = { theme: 'Day 5 Theme', text: '   ' };
    const blankTextPublish = StandaloneNovenaPublishSchema.safeParse({
      slug: 'sacred-heart-of-jesus',
      title: 'Novena to the Sacred Heart of Jesus',
      status: 'published',
      opening: ['Opening prayer.'],
      closing: [DEFAULT_NOVENA_CLOSING],
      invocation: 'Sacred Heart of Jesus, have mercy on us.',
      days: blankTextDays,
    });
    expect(blankTextPublish.success).toBe(false);
  });
});

describe('NovenaTracker in standalone mode', () => {
  beforeEach(() => {
    setNavigatorOnline(true);
    mockRouterRefresh.mockReset();
    mockToggleStandaloneNovenaDayAction.mockReset().mockResolvedValue({
      ok: true,
      completedDays: [true, false, false, false, false, false, false, false, false],
    });
    mockSaveStandaloneNovenaIntentionAction.mockReset().mockResolvedValue({
      ok: true,
      intention: 'For peace in our family',
    });
    mockResetStandaloneNovenaDaysAction.mockReset().mockResolvedValue({
      ok: true,
      completedDays: Array.from({ length: 9 }, () => false),
      intention: 'For peace in our family',
    });
    mockRemoveStandaloneNovenaAction.mockReset().mockResolvedValue({ ok: true });
    mockUpdateNovenaReaderStepAction.mockReset().mockResolvedValue({ ok: true, readerStep: 2 });
    mockEnqueueOfflineMutation.mockReset().mockResolvedValue({
      id: 'queued-1',
      userId: USER_ID,
      kind: 'standalone_novena_day',
      novenaId: NOVENA_ID,
      novenaSlug: 'sacred-heart-of-jesus',
      dayIndex: 0,
      completed: true,
      createdAt: Date.now(),
    });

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
    setNavigatorOnline(true);
    vi.unstubAllGlobals();
  });

  it('toggles day, saves intention, resets days keeping intention, and removes standalone novena', async () => {
    render(
      <NovenaTracker
        userId={USER_ID}
        target={{
          kind: 'standalone',
          novenaId: NOVENA_ID,
          novenaSlug: 'sacred-heart-of-jesus',
          subtitle: 'Confidence in the merciful heart of Christ',
        }}
        novena={{
          id: NOVENA_ID,
          title: 'Novena to the Sacred Heart of Jesus',
          when_prayed: 'Any nine days.',
          opening: ['O my Jesus, behold I ask.', '(Mention your intention.)'],
          closing: [DEFAULT_NOVENA_CLOSING],
          invocation: 'Sacred Heart of Jesus, I place all my trust in you.',
          days: createValidStandaloneDays(),
        }}
        initialCompletedDays={Array.from({ length: 9 }, () => false)}
        initialIntention={null}
        initialHasProgressRow={false}
        initialReaderStep={1}
      />,
    );

    expect(screen.getByRole('link', { name: 'Back to Novenas' })).toHaveAttribute(
      'href',
      '/prayers?tab=novenas',
    );

    // Toggle Day 1
    fireEvent.click(screen.getByRole('button', { name: 'I prayed day 1' }));
    await waitFor(() => {
      expect(mockToggleStandaloneNovenaDayAction).toHaveBeenCalledWith({
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
        dayIndex: 0,
        completed: true,
      });
    });
    expect(screen.getByText('1 of 9 days prayed')).toBeInTheDocument();

    // Save private intention
    const intentionInput = screen.getByLabelText('Your private intention') as HTMLTextAreaElement;
    fireEvent.change(intentionInput, { target: { value: 'For peace in our family' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save intention' }));

    await waitFor(() => {
      expect(mockSaveStandaloneNovenaIntentionAction).toHaveBeenCalledWith({
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
        intention: 'For peace in our family',
      });
    });
    expect(screen.getByText('Private intention saved.')).toBeInTheDocument();

    // Reset days while keeping private intention
    fireEvent.click(screen.getByRole('button', { name: 'Reset days' }));
    await waitFor(() => {
      expect(mockResetStandaloneNovenaDaysAction).toHaveBeenCalledWith({
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
      });
    });
    expect(screen.getByText('0 of 9 days prayed')).toBeInTheDocument();
    expect(intentionInput.value).toBe('For peace in our family');

    // Remove novena clears everything
    fireEvent.click(screen.getByRole('button', { name: 'Remove novena' }));
    await waitFor(() => {
      expect(mockRemoveStandaloneNovenaAction).toHaveBeenCalledWith({
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
      });
    });
    expect(intentionInput.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Reset days' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove novena' })).not.toBeInTheDocument();
    expect(mockRouterRefresh).not.toHaveBeenCalled();
  });

  it('queues standalone_novena_day mutation offline without calling the server action', async () => {
    setNavigatorOnline(false);

    render(
      <NovenaTracker
        userId={USER_ID}
        target={{
          kind: 'standalone',
          novenaId: NOVENA_ID,
          novenaSlug: 'sacred-heart-of-jesus',
          subtitle: null,
        }}
        novena={{
          id: NOVENA_ID,
          title: 'Novena to the Sacred Heart of Jesus',
          when_prayed: null,
          opening: ['Opening prayer.'],
          closing: [DEFAULT_NOVENA_CLOSING],
          invocation: 'Sacred Heart of Jesus, have mercy on us.',
          days: createValidStandaloneDays(),
        }}
        initialCompletedDays={Array.from({ length: 9 }, () => false)}
        initialIntention={null}
        initialHasProgressRow={false}
        initialReaderStep={1}
      />,
    );

    expect(screen.getByText('General Devotion')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'I prayed day 1' }));

    await waitFor(() => {
      expect(mockEnqueueOfflineMutation).toHaveBeenCalledWith({
        userId: USER_ID,
        kind: 'standalone_novena_day',
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
        dayIndex: 0,
        completed: true,
      });
    });
    expect(mockToggleStandaloneNovenaDayAction).not.toHaveBeenCalled();
    expect(screen.getByText('1 of 9 days prayed')).toBeInTheDocument();
    expect(screen.getByText('Saved offline — will sync when connected.')).toBeInTheDocument();
  });
});

describe('StandaloneNovenaPage unauthenticated preview gate & metadata', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset();
    mockCreateServerSupabaseClient.mockReset();
    mockLoadPublicStandaloneNovenaOgPreview.mockReset();
    mockLoadStandaloneNovenaPageData.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders SignInGate from loadPublicStandaloneNovenaOgPreview and never calls loadStandaloneNovenaPageData when signed out', async () => {
    const fakeSupabase = {};
    mockGetCurrentUser.mockResolvedValue({ supabase: fakeSupabase, user: null });
    mockCreateServerSupabaseClient.mockResolvedValue(fakeSupabase);
    mockLoadPublicStandaloneNovenaOgPreview.mockResolvedValue({
      slug: 'sacred-heart-of-jesus',
      title: 'Novena to the Sacred Heart of Jesus',
      subtitle: 'Confidence in the merciful heart of Christ',
      when_prayed: 'Traditionally nine days before the Solemnity of the Sacred Heart.',
    });

    const pageModule = await import('@/app/(reader)/prayers/novenas/[slug]/page');

    const metadata = await pageModule.generateMetadata({
      params: Promise.resolve({ slug: 'sacred-heart-of-jesus' }),
    });
    expect(metadata.title).toBe('Novena to the Sacred Heart of Jesus');
    expect(metadata.openGraph).toMatchObject({
      title: 'Novena to the Sacred Heart of Jesus · SAINTLY',
      type: 'article',
    });

    const element = await pageModule.default({
      params: Promise.resolve({ slug: 'sacred-heart-of-jesus' }),
    });
    render(element);

    expect(mockLoadPublicStandaloneNovenaOgPreview).toHaveBeenCalledWith(
      fakeSupabase,
      'sacred-heart-of-jesus',
    );
    expect(mockLoadStandaloneNovenaPageData).not.toHaveBeenCalled();
    expect(
      screen.getByRole('heading', { name: 'Sign in to pray Novena to the Sacred Heart of Jesus' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Confidence in the merciful heart of Christ')).toBeInTheDocument();
    expect(
      screen.getByText('Traditionally nine days before the Solemnity of the Sacred Heart.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login?next=%2Fprayers%2Fnovenas%2Fsacred-heart-of-jesus',
    );
  });
});

describe('GET /api/offline-pack pagination & applyQueuedMutationsToPack standalone support', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset();
  });

  it('paginates saint_prayers past 1,000 rows and includes standaloneNovenas & standaloneNovenaProgress', async () => {
    const allSaintPrayers = Array.from({ length: 1050 }, (_, index) => ({
      id: `sp-${index + 1}`,
      saint_id: SAINT_ID,
      slug: `prayer-${index + 1}`,
      title: `Saint Prayer ${index + 1}`,
      kind: 'Traditional',
      note: null,
      text: [`Prayer line ${index + 1}.`],
      sort_order: index + 1,
    }));
    const rangeCalls: Array<[number, number]> = [];

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'saints') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({ data: [], error: null }),
                  }),
                }),
              }),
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
        if (table === 'saint_prayers') {
          return {
            select: vi.fn().mockReturnValue({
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
            }),
          };
        }
        if (table === 'saint_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          };
        }
        if (table === 'standalone_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({
                    data: [
                      {
                        id: NOVENA_ID,
                        slug: 'sacred-heart-of-jesus',
                        title: 'Novena to the Sacred Heart of Jesus',
                        subtitle: 'Confidence in Christ',
                        when_prayed: 'Any nine days.',
                        opening: ['Opening line.'],
                        closing: [DEFAULT_NOVENA_CLOSING],
                        invocation: 'Sacred Heart of Jesus, I trust in you.',
                        days: createValidStandaloneDays(),
                        sort_order: 1,
                      },
                    ],
                    error: null,
                  }),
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
        if (table === 'user_novena_progress') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          };
        }
        if (table === 'user_standalone_novena_progress') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({
                  data: [
                    {
                      novena_id: NOVENA_ID,
                      completed_days: [true, false, false, false, false, false, false, false, false],
                      intention: 'For peace',
                      completed_at: null,
                      updated_at: '2026-06-01T10:00:00Z',
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    };

    mockGetCurrentUser.mockResolvedValue({
      supabase: mockSupabase,
      user: { id: USER_ID },
    });

    const { GET } = await import('@/app/api/offline-pack/route');
    const response = await GET(new Request('https://saintly.app/api/offline-pack'));
    const payload = (await response.json()) as OfflinePackPayload;

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Saintly-Auth')).toBe('authenticated');
    expect(rangeCalls).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    expect(payload.saintPrayers).toHaveLength(1050);
    expect(payload.saintPrayers[0].slug).toBe('prayer-1');
    expect(payload.saintPrayers[1049].slug).toBe('prayer-1050');
    expect(payload.standaloneNovenas).toHaveLength(1);
    expect(payload.standaloneNovenas[0].slug).toBe('sacred-heart-of-jesus');
    expect(payload.standaloneNovenaProgress).toEqual([
      {
        novena_id: NOVENA_ID,
        completed_days: [true, false, false, false, false, false, false, false, false],
        intention: 'For peace',
        completed_at: null,
        updated_at: '2026-06-01T10:00:00Z',
      },
    ]);
  });

  it('applyQueuedMutationsToPack handles standalone_novena_day mutations and legacy cached packs missing standalone fields', () => {
    // Simulate an older v1 cached snapshot created before Milestone 7
    const legacyPack = {
      version: 1,
      userId: USER_ID,
      syncedAt: '2026-05-01T08:00:00Z',
      saints: [],
      dailyPrayers: [],
      saintPrayers: [],
      saintNovenas: [],
      favouriteSaintIds: [],
      novenaProgress: [],
    } as unknown as OfflinePackPayload;

    const mutations: OfflineQueuedMutation[] = [
      {
        id: 'm1',
        userId: USER_ID,
        kind: 'standalone_novena_day',
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
        dayIndex: 0,
        completed: true,
        createdAt: 1,
      },
      {
        id: 'm2',
        userId: USER_ID,
        kind: 'standalone_novena_day',
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
        dayIndex: 2,
        completed: true,
        createdAt: 2,
      },
      {
        id: 'm3',
        userId: 'other-user-id',
        kind: 'standalone_novena_day',
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
        dayIndex: 1,
        completed: true,
        createdAt: 3,
      },
    ];

    const updated = applyQueuedMutationsToPack(legacyPack, mutations);

    expect(updated.standaloneNovenas).toEqual([]);
    expect(updated.standaloneNovenaProgress).toHaveLength(1);
    expect(updated.standaloneNovenaProgress[0]).toMatchObject({
      novena_id: NOVENA_ID,
      completed_days: [true, false, true, false, false, false, false, false, false],
      intention: null,
      completed_at: null,
    });

    // Completing all 9 days stamps completed_at, and unchecking one clears it
    const completeMutations: OfflineQueuedMutation[] = [1, 3, 4, 5, 6, 7, 8].map((dayIndex) => ({
      id: `fill-${dayIndex}`,
      userId: USER_ID,
      kind: 'standalone_novena_day',
      novenaId: NOVENA_ID,
      novenaSlug: 'sacred-heart-of-jesus',
      dayIndex,
      completed: true,
      createdAt: 10 + dayIndex,
    }));

    const completedPack = applyQueuedMutationsToPack(updated, completeMutations);
    expect(completedPack.standaloneNovenaProgress[0].completed_days).toEqual(
      Array.from({ length: 9 }, () => true),
    );
    expect(completedPack.standaloneNovenaProgress[0].completed_at).not.toBeNull();

    const uncheckedPack = applyQueuedMutationsToPack(completedPack, [
      {
        id: 'uncheck-8',
        userId: USER_ID,
        kind: 'standalone_novena_day',
        novenaId: NOVENA_ID,
        novenaSlug: 'sacred-heart-of-jesus',
        dayIndex: 8,
        completed: false,
        createdAt: 100,
      },
    ]);
    expect(uncheckedPack.standaloneNovenaProgress[0].completed_days[8]).toBe(false);
    expect(uncheckedPack.standaloneNovenaProgress[0].completed_at).toBeNull();
  });
});
