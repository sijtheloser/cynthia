import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TodayLoading from '@/app/(reader)/(today)/loading';
import FavouritesLoading from '@/app/(reader)/favourites/loading';
import PrayersLoading from '@/app/(reader)/prayers/(index)/loading';
import SaintsLoading from '@/app/(reader)/saints/(index)/loading';
import SaintDetailLoading from '@/app/(reader)/saints/[slug]/(detail)/loading';
import { FavouriteButton } from '@/components/reader/FavouriteButton';
import { NovenaTracker } from '@/components/reader/NovenaTracker';
import { SaintDetailView } from '@/components/reader/SaintDetailView';
import { TabBar } from '@/components/reader/TabBar';
import type { SaintDetailData } from '@/lib/saints/queries';

const mockRouterRefresh = vi.fn();
const mockToggleSaintFavouriteAction = vi.fn();
const mockToggleFavouriteAction = vi.fn();
const mockToggleNovenaDayAction = vi.fn();
const mockEnqueueOfflineMutation = vi.fn();

let mockPathname = '/saints/joseph';
let mockOfflineUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRouterRefresh,
  }),
  usePathname: () => mockPathname,
}));

vi.mock('@/components/reader/OfflineSyncProvider', () => ({
  useOfflineSyncContext: () => ({
    userId: mockOfflineUserId,
  }),
}));

vi.mock('@/app/(reader)/saints/actions', () => ({
  toggleSaintFavouriteAction: (...args: unknown[]) => mockToggleSaintFavouriteAction(...args),
}));

vi.mock('@/lib/saints/user-actions', () => ({
  toggleFavouriteAction: (...args: unknown[]) => mockToggleFavouriteAction(...args),
  toggleNovenaDayAction: (...args: unknown[]) => mockToggleNovenaDayAction(...args),
  saveNovenaIntentionAction: vi.fn(),
  resetNovenaDaysAction: vi.fn(),
  removeNovenaAction: vi.fn(),
  toggleStandaloneNovenaDayAction: vi.fn(),
  saveStandaloneNovenaIntentionAction: vi.fn(),
  resetStandaloneNovenaDaysAction: vi.fn(),
  removeStandaloneNovenaAction: vi.fn(),
  updateNovenaReaderStepAction: vi.fn(),
}));

vi.mock('@/lib/offline/idb', async () => {
  const actual = await vi.importActual<typeof import('@/lib/offline/idb')>('@/lib/offline/idb');
  return {
    ...actual,
    enqueueOfflineMutation: (...args: unknown[]) => mockEnqueueOfflineMutation(...args),
  };
});

const SAINT_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function createSaintDetailFixture(overrides: Partial<SaintDetailData> = {}): SaintDetailData {
  return {
    saint: {
      id: SAINT_ID,
      slug: 'joseph',
      name: 'Saint Joseph',
      subtitle: 'Foster-father of Jesus and Spouse of Mary',
      feast_month: 3,
      feast_day: 19,
      rank: 'Solemnity',
      patron_of: ['Universal Church', 'Workers'],
      teaser: 'Guardian of the Holy Family.',
      portrait_path: null,
      portrait_alt: 'Portrait of Saint Joseph',
      portrait_pos_x: 50,
      portrait_pos_y: 20,
      tint_primary: '#0a2a59',
      tint_secondary: '#1c4478',
      background: 'Joseph was a carpenter of Nazareth.',
      lived: '1st century',
      honours: 'Patron of the Universal Church',
      life: ['He guarded Jesus and Mary with quiet fidelity.'],
      message_quote: 'Be still and trust God in hidden labour.',
      message_source: 'Christian tradition',
      message_text: 'Fidelity in ordinary duties becomes prayer.',
      portrait_credit: 'Public domain studio archive',
      source_url: 'https://www.vatican.va/example',
    },
    prayers: [
      {
        id: 'p1',
        slug: 'prayer-to-st-joseph',
        title: 'Prayer to Saint Joseph',
        kind: 'Traditional',
        note: 'Prayed for families and workers',
        sort_order: 1,
      },
    ],
    novena: {
      id: 'n1',
      title: 'Novena to Saint Joseph',
      when_prayed: 'Traditionally before March 19',
    },
    isFavourite: false,
    completedDays: [true, true, false, false, false, false, false, false, false],
    commonPrayers: [],
    ...overrides,
  };
}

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
      when_prayed: 'Traditionally prayed March 10–18.',
      opening: ['Saint Joseph, guardian of the Redeemer, I come to you with trust.'],
      closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
      invocation: 'Saint Joseph, pray for us.',
      days: Array.from({ length: 9 }, (_, index) => ({
        theme: `Day ${index + 1} Theme`,
        text: `Reflection text for day ${index + 1}.`,
      })),
    },
  };
}

function setNavigatorOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

describe('Phase 3: Local Story <-> Prayers switching & history sync', () => {
  beforeEach(() => {
    mockPathname = '/saints/joseph';
    window.history.replaceState({ testKey: 'story' }, '', '/saints/joseph');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('switches Story <-> Prayers locally via replaceState on normal clicks and preserves modifier-key links', () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    const detail = createSaintDetailFixture();

    render(<SaintDetailView detail={detail} activeTab="story" />);

    const storyTab = screen.getByRole('tab', { name: 'Story' });
    const prayersTab = screen.getByRole('tab', { name: 'Prayers & Novenas' });
    const bottomCta = screen.getByRole('link', { name: 'Prayers and novenas' });

    expect(storyTab).toHaveAttribute('aria-selected', 'true');
    expect(prayersTab).toHaveAttribute('aria-selected', 'false');
    expect(bottomCta).toHaveAttribute('href', '/saints/joseph/prayers');

    // Modifier-key click must NOT call preventDefault or replaceState
    const ctrlClickAccepted = fireEvent.click(prayersTab, { ctrlKey: true });
    expect(ctrlClickAccepted).toBe(true);
    expect(replaceStateSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: 'Story' })).toHaveAttribute('aria-selected', 'true');

    // Normal click on Prayers & Novenas tab updates locally + replaceState
    const normalClickUnprevented = fireEvent.click(prayersTab);
    expect(normalClickUnprevented).toBe(false);
    expect(replaceStateSpy).toHaveBeenCalledWith(
      { testKey: 'story' },
      '',
      '/saints/joseph/prayers',
    );
    expect(screen.getByRole('tab', { name: 'Prayers & Novenas' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('heading', { name: 'Prayers' })).toBeInTheDocument();

    // Normal click on Story tab switches back locally + replaceState
    replaceStateSpy.mockClear();
    const storyClickUnprevented = fireEvent.click(storyTab);
    expect(storyClickUnprevented).toBe(false);
    expect(replaceStateSpy).toHaveBeenCalledWith({ testKey: 'story' }, '', '/saints/joseph');
    expect(screen.getByRole('tab', { name: 'Story' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Who was Saint Joseph?' })).toBeInTheDocument();

    // Bottom "Prayers and novenas" CTA switches locally + replaceState on normal click
    replaceStateSpy.mockClear();
    const ctaClickUnprevented = fireEvent.click(
      screen.getByRole('link', { name: 'Prayers and novenas' }),
    );
    expect(ctaClickUnprevented).toBe(false);
    expect(replaceStateSpy).toHaveBeenCalledWith(
      { testKey: 'story' },
      '',
      '/saints/joseph/prayers',
    );
    expect(screen.getByRole('tab', { name: 'Prayers & Novenas' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // popstate syncs tab back to URL pathname
    window.history.replaceState(null, '', '/saints/joseph');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(screen.getByRole('tab', { name: 'Story' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Phase 3: Live #fav-badge optimistic sync & rollback in TabBar', () => {
  beforeEach(() => {
    mockPathname = '/saints/joseph';
    mockOfflineUserId = USER_ID;
    setNavigatorOnline(true);
    mockRouterRefresh.mockReset();
    mockToggleFavouriteAction.mockReset();
    mockToggleSaintFavouriteAction.mockReset();
    mockEnqueueOfflineMutation.mockReset().mockResolvedValue({});
  });

  afterEach(() => {
    cleanup();
    setNavigatorOnline(true);
  });

  it('updates #fav-badge optimistically from FavouriteButton and rolls back on server error or mismatch', async () => {
    let resolveToggle!: (value: { ok: true; saved: boolean }) => void;
    mockToggleFavouriteAction.mockImplementationOnce(
      () =>
        new Promise<{ ok: true; saved: boolean }>((resolve) => {
          resolveToggle = resolve;
        }),
    );

    render(
      <>
        <FavouriteButton
          saintId={SAINT_ID}
          saintSlug="joseph"
          saintName="Saint Joseph"
          initialSaved={false}
        />
        <TabBar favouriteCount={0} />
      </>,
    );

    const badge = document.getElementById('fav-badge');
    expect(badge).not.toBeNull();
    expect(badge).toHaveAttribute('hidden');
    expect(screen.getByRole('navigation', { name: 'Main' })).not.toHaveClass('backdrop-blur-md');

    // Optimistically increments 0 -> 1 before server resolves
    fireEvent.click(screen.getByRole('button', { name: 'Save Saint Joseph to favourites' }));
    expect(badge).not.toHaveAttribute('hidden');
    expect(badge).toHaveTextContent('1');

    await act(async () => {
      resolveToggle({ ok: true, saved: true });
    });
    expect(badge).toHaveTextContent('1');
    expect(mockRouterRefresh).not.toHaveBeenCalled();

    // Decrementing fails on server -> rolls back 1 -> 0 -> 1
    mockToggleFavouriteAction.mockResolvedValueOnce({ ok: false, error: 'Server failed' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Saint Joseph from favourites' }));
    expect(badge).toHaveAttribute('hidden');

    await waitFor(() => {
      expect(badge).not.toHaveAttribute('hidden');
    });
    expect(badge).toHaveTextContent('1');

    // Mismatch (clicked remove -> optimistic -1, server returns saved: true) adjusts badge back to 1
    mockToggleFavouriteAction.mockResolvedValueOnce({ ok: true, saved: true });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Saint Joseph from favourites' }));
    await waitFor(() => {
      expect(mockToggleFavouriteAction).toHaveBeenCalledTimes(3);
    });
    expect(badge).not.toHaveAttribute('hidden');
    expect(badge).toHaveTextContent('1');
  });

  it('updates #fav-badge optimistically from SaintDetailView offline and rolls back on online error', async () => {
    const detail = createSaintDetailFixture({ isFavourite: false });

    render(
      <>
        <SaintDetailView detail={detail} activeTab="story" />
        <TabBar favouriteCount={2} />
      </>,
    );

    const badge = document.getElementById('fav-badge');
    expect(badge).toHaveTextContent('2');

    // Offline enqueue keeps optimistic badge increment
    setNavigatorOnline(false);
    fireEvent.click(screen.getByRole('button', { name: 'Save Saint Joseph to favourites' }));
    await waitFor(() => {
      expect(mockEnqueueOfflineMutation).toHaveBeenCalledTimes(1);
    });
    expect(badge).toHaveTextContent('3');

    // Online non-offline rejection rolls back decrement 3 -> 2 -> 3
    setNavigatorOnline(true);
    mockToggleSaintFavouriteAction.mockRejectedValueOnce(new Error('500 Internal Server Error'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Saint Joseph from favourites' }));
    expect(badge).toHaveTextContent('2');

    await waitFor(() => {
      expect(badge).toHaveTextContent('3');
    });
    expect(mockRouterRefresh).not.toHaveBeenCalled();
  });
});

describe('Phase 3: Optimistic NovenaTracker day toggle & rollback', () => {
  beforeEach(() => {
    setNavigatorOnline(true);
    mockOfflineUserId = USER_ID;
    mockRouterRefresh.mockReset();
    mockToggleNovenaDayAction.mockReset();
    mockEnqueueOfflineMutation.mockReset().mockResolvedValue({});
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

  it('applies optimistic day state immediately and rolls back days + hasProgressRow on server failure', async () => {
    let resolveAction!: (value: { ok: false; error: string }) => void;
    mockToggleNovenaDayAction.mockImplementationOnce(
      () =>
        new Promise<{ ok: false; error: string }>((resolve) => {
          resolveAction = resolve;
        }),
    );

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

    const stickyBar = container.querySelector('.sticky');
    expect(stickyBar).not.toBeNull();
    expect(stickyBar).not.toHaveClass('backdrop-blur-md');

    expect(screen.getByText('0 of 9 days prayed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset days' })).not.toBeInTheDocument();

    // Immediately updates optimistically before server action settles
    fireEvent.click(screen.getByRole('button', { name: 'I prayed day 1' }));
    expect(screen.getByText('1 of 9 days prayed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark day 1 as not prayed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset days' })).toBeInTheDocument();

    // Server returns error -> rolls back both completedDays and hasProgressRow
    await act(async () => {
      resolveAction({ ok: false, error: 'Database unavailable.' });
    });

    expect(screen.getByText('0 of 9 days prayed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I prayed day 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset days' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Database unavailable.');
    expect(mockRouterRefresh).not.toHaveBeenCalled();

    // Non-offline thrown error also rolls back
    mockToggleNovenaDayAction.mockRejectedValueOnce(new Error('Unexpected failure'));
    fireEvent.click(screen.getByRole('button', { name: 'I prayed day 1' }));
    expect(screen.getByText('1 of 9 days prayed')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Could not update novena progress. Please try again.',
      );
    });
    expect(screen.getByText('0 of 9 days prayed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset days' })).not.toBeInTheDocument();
  });
});

describe('Phase 3: Reader loading.tsx skeletons', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders all 5 reader loading skeletons with role="status", accessible labels, and zero hardcoded hex colors', () => {
    const skeletons = [
      { Component: TodayLoading, label: "Loading today's saint", file: 'src/app/(reader)/(today)/loading.tsx' },
      { Component: SaintsLoading, label: 'Loading saints library', file: 'src/app/(reader)/saints/(index)/loading.tsx' },
      {
        Component: SaintDetailLoading,
        label: 'Loading saint details',
        file: 'src/app/(reader)/saints/[slug]/(detail)/loading.tsx',
      },
      { Component: PrayersLoading, label: 'Loading prayers', file: 'src/app/(reader)/prayers/(index)/loading.tsx' },
      { Component: FavouritesLoading, label: 'Loading favourites', file: 'src/app/(reader)/favourites/loading.tsx' },
    ];

    for (const { Component, label, file } of skeletons) {
      const { unmount } = render(<Component />);
      const status = screen.getByRole('status', { name: label });
      expect(status).toBeInTheDocument();
      expect(status.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);

      const source = fs.readFileSync(path.join(process.cwd(), file), 'utf8');
      expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
      unmount();
    }
  });
});
