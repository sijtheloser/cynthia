import '@testing-library/jest-dom/vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrayerReader } from '@/components/reader/PrayerReader';
import { PrayersHubClient } from '@/components/reader/PrayersHubClient';
import { getReaderStepStorageKey } from '@/lib/offline/purge';
import {
  buildSaintPrayerGroupSearchIndex,
  classifySaintPrayerKind,
  filterDailyPrayers,
  filterIndexedSaintPrayerGroupsByKind,
  filterNovenas,
  sortSaintPrayerGroupsForHub,
} from '@/lib/saints/catalog-helpers';
import {
  buildPrayerOgMetadata,
  groupAndFilterSaintPrayers,
  loadPublicPrayerOgPreview,
  type PrayersHubData,
  type SaintPrayerGroup,
} from '@/lib/saints/prayer-queries';
import type { Database } from '@/lib/supabase/database.types';

const mockUpdateReaderStepAction = vi.fn();

vi.mock('@/app/(reader)/prayers/actions', () => ({
  updateReaderStepAction: (...args: unknown[]) => mockUpdateReaderStepAction(...args),
}));

function createStorageStub(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    api: {
      get length() {
        return store.size;
      },
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    },
  };
}

function createSaintPrayerGroupsFixture(count: number): SaintPrayerGroup[] {
  const base: SaintPrayerGroup[] = [
    {
      saint: {
        id: 's-joseph',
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
          saint_id: 's-joseph',
          slug: 'memorare',
          title: 'Memorare to Saint Joseph',
          kind: 'Traditional',
          note: 'Confidence in his protection',
          sort_order: 0,
        },
        {
          id: 'sp-2',
          saint_id: 's-joseph',
          slug: 'to-you-o-blessed-joseph',
          title: 'To You, O Blessed Joseph',
          kind: 'Traditional · Pope Leo XIII',
          note: 'Prayed after the Rosary',
          sort_order: 1,
        },
      ],
    },
    {
      saint: {
        id: 's-therese',
        slug: 'therese',
        name: 'Saint Thérèse of Lisieux',
        feast_month: 10,
        feast_day: 1,
        portrait_path: null,
        portrait_alt: 'Portrait of Saint Thérèse',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      },
      isSaintOfTheDay: false,
      prayers: [
        {
          id: 'sp-3',
          saint_id: 's-therese',
          slug: 'little-way-offering',
          title: 'Offering of the Little Way',
          kind: 'Carmelite Devotion',
          note: 'For trust in small daily sacrifices',
          sort_order: 0,
        },
      ],
    },
  ];

  for (let i = 2; i < count; i += 1) {
    const num = i + 1;
    base.push({
      saint: {
        id: `s-${num}`,
        slug: `saint-${num}`,
        name: `Saint Companion ${num}`,
        feast_month: ((i % 12) + 1),
        feast_day: ((i % 27) + 1),
        portrait_path: null,
        portrait_alt: `Portrait ${num}`,
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      },
      isSaintOfTheDay: false,
      prayers: [
        {
          id: `sp-extra-${num}`,
          saint_id: `s-${num}`,
          slug: `prayer-${num}`,
          title: `Prayer of Companion ${num}`,
          kind: 'Traditional',
          note: null,
          sort_order: 0,
        },
      ],
    });
  }

  return base;
}

function createPrayersHubFixture(groupCount = 2): PrayersHubData {
  return {
    todaySaintId: 's-joseph',
    dailyPrayers: [
      {
        id: 'dp-morning',
        slug: 'morning-offering',
        title: 'Morning Offering',
        category: 'morning',
        kind: 'Traditional',
        note: 'Begin the day with Christ',
        sort_order: 1,
      },
      {
        id: 'dp-devotion',
        slug: 'the-angelus',
        title: 'The Angelus',
        category: 'devotion',
        kind: 'Traditional Marian Devotion',
        note: 'Prayed morning, noon, and evening',
        sort_order: 1,
      },
      {
        id: 'dp-common',
        slug: 'our-father',
        title: 'Our Father',
        category: 'common',
        kind: 'Traditional',
        note: null,
        sort_order: 1,
      },
    ],
    activeNovenas: [
      {
        kind: 'saint',
        key: 'saint:s-joseph',
        saintId: 's-joseph',
        saintSlug: 'joseph',
        saintName: 'Saint Joseph',
        href: '/saints/joseph/novena',
        title: 'Novena to Saint Joseph',
        subtitle: 'Saint Joseph',
        novenaTitle: 'Novena to Saint Joseph',
        completedDays: [true, true, false, false, false, false, false, false, false],
        completedCount: 2,
        nextDay: 3,
        intention: 'Peace and steady work for our family',
        updatedAt: '2026-03-15T08:00:00Z',
      },
    ],
    standaloneNovenas: [
      {
        id: 'stn-sacred-heart',
        slug: 'sacred-heart',
        title: 'Novena to the Sacred Heart of Jesus',
        subtitle: 'Devotion to the Heart of Christ',
        whenPrayed: 'Traditionally prayed before the Solemnity of the Sacred Heart, or any nine days.',
        sortOrder: 1,
        completedDays: [true, false, false, false, false, false, false, false, false],
        completedCount: 1,
        nextDay: 2,
        hasIntention: false,
      },
    ],
    saintNovenas: [
      {
        id: 'sn-joseph',
        saintId: 's-joseph',
        title: 'Novena to Saint Joseph',
        whenPrayed: 'March 10–18, or any nine days',
        saint: createSaintPrayerGroupsFixture(2)[0].saint,
        isSaintOfTheDay: true,
        completedDays: [true, true, false, false, false, false, false, false, false],
        completedCount: 2,
        nextDay: 3,
        hasIntention: true,
      },
      {
        id: 'sn-therese',
        saintId: 's-therese',
        title: 'Rose Novena of Saint Thérèse',
        whenPrayed: 'September 22–30, or any nine days',
        saint: createSaintPrayerGroupsFixture(2)[1].saint,
        isSaintOfTheDay: false,
        completedDays: [false, false, false, false, false, false, false, false, false],
        completedCount: 0,
        nextDay: 1,
        hasIntention: false,
      },
    ],
    saintPrayerGroups: createSaintPrayerGroupsFixture(groupCount),
  };
}

describe('PrayerReader', () => {
  beforeEach(() => {
    mockUpdateReaderStepAction.mockReset();
    mockUpdateReaderStepAction.mockResolvedValue({ ok: true, readerStep: 2 });
    const storage = createStorageStub();
    vi.stubGlobal('localStorage', storage.api);
    document.documentElement.style.removeProperty('--reader-scale');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty('--reader-scale');
  });

  it('applies .rubric strictly to (parenthetical) lines and never to lines starting with "Pray "', () => {
    render(
      <PrayerReader
        userId="user-1"
        initialReaderStep={1}
        eyebrow="Catholic Devotion"
        title="The Angelus"
        kind="Traditional Marian Devotion"
        lines={[
          '(Pause and name your intention.)',
          'Pray for us, O Holy Mother of God.',
          'Pray one Our Father, one Hail Mary, and one Glory Be.',
          '(Let us pray.)',
          'Pour forth, we beseech thee, O Lord, thy grace into our hearts.',
        ]}
        note="Prayed at morning, noon, and evening."
        backHref="/prayers"
        backLabel="Back to Prayers"
      />,
    );

    const rubricIntention = screen.getByText('(Pause and name your intention.)');
    const rubricLetUsPray = screen.getByText('(Let us pray.)');
    const prayForUs = screen.getByText('Pray for us, O Holy Mother of God.');
    const prayOneOurFather = screen.getByText(
      'Pray one Our Father, one Hail Mary, and one Glory Be.',
    );
    const bodyLine = screen.getByText(
      'Pour forth, we beseech thee, O Lord, thy grace into our hearts.',
    );

    expect(rubricIntention).toHaveClass('rubric');
    expect(rubricLetUsPray).toHaveClass('rubric');
    expect(prayForUs).not.toHaveClass('rubric');
    expect(prayOneOurFather).not.toHaveClass('rubric');
    expect(bodyLine).not.toHaveClass('rubric');
    expect(screen.getByText('Prayed at morning, noon, and evening.')).toBeInTheDocument();
  });

  it('syncs reader step from localStorage, updates --reader-scale on A/A clicks, and persists', async () => {
    const storage = createStorageStub({
      [getReaderStepStorageKey('user-1')]: '2',
    });
    vi.stubGlobal('localStorage', storage.api);

    render(
      <PrayerReader
        userId="user-1"
        initialReaderStep={1}
        eyebrow="Saint Joseph"
        title="Memorare to Saint Joseph"
        kind="Traditional"
        lines={['Remember, O most chaste spouse of the Virgin Mary.']}
        backHref="/saints/joseph/prayers"
        backLabel="Back to Saint Joseph prayers"
        novenaHref="/saints/joseph/novena"
      />,
    );

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue('--reader-scale')).toBe('1.15');
    });

    const novenaLink = screen.getByRole('link', { name: /Pray the nine-day novena/i });
    expect(novenaLink).toHaveAttribute('href', '/saints/joseph/novena');

    const largerBtn = screen.getByRole('button', { name: 'Larger text' });
    const smallerBtn = screen.getByRole('button', { name: 'Smaller text' });

    fireEvent.click(largerBtn);

    await waitFor(() => {
      expect(mockUpdateReaderStepAction).toHaveBeenCalledWith({ readerStep: 3 });
    });
    expect(document.documentElement.style.getPropertyValue('--reader-scale')).toBe('1.3');
    expect(storage.store.get(getReaderStepStorageKey('user-1'))).toBe('3');
    expect(largerBtn).toBeDisabled();

    mockUpdateReaderStepAction.mockResolvedValue({ ok: true, readerStep: 2 });
    fireEvent.click(smallerBtn);

    await waitFor(() => {
      expect(mockUpdateReaderStepAction).toHaveBeenCalledWith({ readerStep: 2 });
    });
    expect(document.documentElement.style.getPropertyValue('--reader-scale')).toBe('1.15');
    expect(storage.store.get(getReaderStepStorageKey('user-1'))).toBe('2');
    expect(largerBtn).not.toBeDisabled();
  });

  it('omits the novena CTA when novenaHref is null', () => {
    render(
      <PrayerReader
        userId="user-1"
        initialReaderStep={1}
        eyebrow="Morning Prayer"
        title="Morning Offering"
        kind="Traditional"
        lines={['O Jesus, through the Immaculate Heart of Mary...']}
        backHref="/prayers"
        backLabel="Back to Prayers"
        novenaHref={null}
      />,
    );

    expect(screen.queryByRole('link', { name: /Pray the nine-day novena/i })).not.toBeInTheDocument();
  });
});

describe('PrayersHubClient & prayer helpers', () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('switches cleanly across Daily, Novenas (Active Novenas first + --gold-ui bars only when started), and Saint Prayers', () => {
    const data = createPrayersHubFixture(2);
    render(<PrayersHubClient data={data} activeTimeBucket="morning" />);

    // Default tab: Daily, omitting empty Evening Prayers cleanly & hiding redundant Traditional eyebrow
    expect(screen.getByRole('tab', { name: 'Daily' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Morning Prayers' })).toBeInTheDocument();
    expect(screen.getByText('For this morning')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Evening Prayers' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Catholic Devotions' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Common Prayers' })).toBeInTheDocument();
    expect(screen.queryByText('Traditional')).not.toBeInTheDocument();
    expect(screen.getByText(/Traditional Marian Devotion/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Morning Offering/i })).toHaveAttribute(
      'href',
      '/prayers/morning-offering',
    );

    // Category pill & search inside Daily
    const catGroup = screen.getByRole('group', { name: 'Filter daily prayers by category' });
    fireEvent.click(within(catGroup).getByRole('button', { name: 'Devotions' }));
    expect(screen.getByRole('link', { name: /The Angelus/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Morning Offering/i })).not.toBeInTheDocument();
    fireEvent.click(within(catGroup).getByRole('button', { name: 'All' }));

    fireEvent.change(screen.getByLabelText('Search daily prayers'), { target: { value: 'angelus' } });
    expect(screen.getByRole('link', { name: /The Angelus/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Our Father/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    // Switch to Novenas
    fireEvent.click(screen.getByRole('tab', { name: 'Novenas' }));
    expect(screen.getByRole('tab', { name: 'Novenas' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Active Novenas' })).toBeInTheDocument();
    expect(screen.getByText('Day 3 of 9')).toBeInTheDocument();
    expect(screen.getByText(/Peace and steady work for our family/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pray Day 3' })).toHaveAttribute(
      'href',
      '/saints/joseph/novena',
    );

    // Progress bars render on started novenas (Active Joseph + catalog Joseph = 2, Sacred Heart = 1),
    // and NOT on unstarted Rose Novena (0 of 9)
    const progressBars = screen.getAllByRole('img', { name: '2 of 9 days prayed' });
    expect(progressBars.length).toBeGreaterThanOrEqual(2);
    const activeBars = Array.from(progressBars[0].children) as HTMLElement[];
    expect(activeBars).toHaveLength(9);
    expect(activeBars[0].style.background).toBe('var(--gold-ui)');
    expect(activeBars[2].style.background).toBe('var(--surface-2)');
    expect(screen.queryByRole('img', { name: '0 of 9 days prayed' })).not.toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'General Devotion Novenas' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Novena to the Sacred Heart of Jesus/i }),
    ).toHaveAttribute('href', '/prayers/novenas/sacred-heart');

    expect(screen.getByRole('heading', { name: 'Saint Novenas' })).toBeInTheDocument();
    expect(screen.getByText('Rose Novena of Saint Thérèse')).toBeInTheDocument();

    // Novena search hides unrelated items
    fireEvent.change(screen.getByLabelText('Search novenas'), { target: { value: 'rose' } });
    expect(screen.getByText('Rose Novena of Saint Thérèse')).toBeInTheDocument();
    expect(screen.queryByText('Novena to the Sacred Heart of Jesus')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    // Switch to Saint Prayers
    fireEvent.click(screen.getByRole('tab', { name: 'Saint Prayers' }));
    expect(screen.getByRole('tab', { name: 'Saint Prayers' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    const josephToggle = screen.getByRole('button', { name: /Saint Joseph/i });
    expect(josephToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /Memorare to Saint Joseph/i })).toHaveAttribute(
      'href',
      '/saints/joseph/prayers/memorare',
    );
    expect(screen.getByRole('link', { name: /All Saint Joseph prayers/i })).toHaveAttribute(
      'href',
      '/saints/joseph/prayers',
    );

    // Collapse Saint Joseph group
    fireEvent.click(josephToggle);
    expect(josephToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: /Memorare to Saint Joseph/i })).not.toBeInTheDocument();

    // Filter with diacritic-insensitive search ("therese")
    const searchInput = screen.getByLabelText('Search saint prayers');
    fireEvent.change(searchInput, { target: { value: 'therese' } });
    expect(screen.queryByRole('button', { name: /Saint Joseph/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Offering of the Little Way/i })).toHaveAttribute(
      'href',
      '/saints/therese/prayers/little-way-offering',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('button', { name: /Saint Joseph/i })).toBeInTheDocument();
  });

  it('paginates Saint Novenas at 12 and Saint Prayer groups at 15, ordering Today first then honorific-free A-Z', () => {
    const base = createPrayersHubFixture(18);
    base.saintPrayerGroups.push({
      saint: {
        id: 's-agnes',
        slug: 'agnes',
        name: 'Saint Agnes',
        feast_month: 1,
        feast_day: 21,
        portrait_path: null,
        portrait_alt: 'Agnes',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      },
      isSaintOfTheDay: false,
      prayers: [
        {
          id: 'sp-agnes-collect',
          saint_id: 's-agnes',
          slug: 'collect',
          title: 'Collect for Saint Agnes',
          kind: 'Traditional · Roman Missal',
          note: null,
          sort_order: 0,
        },
        {
          id: 'sp-agnes-intercession',
          saint_id: 's-agnes',
          slug: 'purity',
          title: 'Prayer for Purity',
          kind: 'Prayer',
          note: null,
          sort_order: 1,
        },
      ],
    });
    base.saintNovenas = Array.from({ length: 15 }, (_, idx) => ({
      id: `sn-${idx + 1}`,
      saintId: `s-${idx + 1}`,
      title: `Novena ${idx + 1}`,
      whenPrayed: 'Any nine days',
      saint: {
        id: `s-${idx + 1}`,
        slug: `saint-${idx + 1}`,
        name: `Saint Novena ${String(idx + 1).padStart(2, '0')}`,
        feast_month: 1,
        feast_day: idx + 1,
        portrait_path: null,
        portrait_alt: 'Portrait',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      },
      isSaintOfTheDay: idx === 0,
      completedDays: Array(9).fill(false),
      completedCount: 0,
      nextDay: 1,
      hasIntention: false,
    }));

    render(<PrayersHubClient data={base} initialTab="novenas" />);
    const saintNovenasRegion = screen.getByRole('region', { name: 'Saint Novenas' });
    expect(within(saintNovenasRegion).getAllByRole('listitem')).toHaveLength(12);
    expect(screen.getByText('Showing 12 of 15 saint novenas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show more novenas' }));
    expect(within(saintNovenasRegion).getAllByRole('listitem')).toHaveLength(15);

    fireEvent.click(screen.getByRole('tab', { name: 'Saint Prayers' }));
    const saintPanel = screen.getByRole('tabpanel', { name: 'Saint Prayers' });
    expect(within(saintPanel).getAllByRole('listitem')).toHaveLength(15);
    expect(screen.getByText('Showing 15 of 19 saints')).toBeInTheDocument();

    // Order: Saint Joseph (Today) first, then Saint Agnes (A) before Saint Companion 3 (C)
    const buttons = within(saintPanel)
      .getAllByRole('button')
      .filter((btn) => btn.hasAttribute('aria-expanded'));
    expect(buttons[0]).toHaveTextContent('Saint Joseph');
    expect(buttons[1]).toHaveTextContent('Saint Agnes');

    // Type filter pills filter down to Roman Missal collects and auto-expand matches
    const typeGroup = screen.getByRole('group', { name: 'Filter saint prayers by type' });
    fireEvent.click(within(typeGroup).getByRole('button', { name: 'Roman Missal' }));
    expect(screen.getByRole('link', { name: /Collect for Saint Agnes/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Prayer for Purity/i })).not.toBeInTheDocument();
  });

  it('defaults saint prayer groups collapsed when > 8 groups exist and auto-expands on search', () => {
    const largeHub = createPrayersHubFixture(10);
    render(<PrayersHubClient data={largeHub} initialTab="saints" />);

    const josephToggle = screen.getByRole('button', { name: /Saint Joseph/i });
    expect(josephToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: /Memorare to Saint Joseph/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search saint prayers'), {
      target: { value: 'pope leo' },
    });

    const expandedJoseph = screen.getByRole('button', { name: /Saint Joseph/i });
    expect(expandedJoseph).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /To You, O Blessed Joseph/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Memorare to Saint Joseph/i })).not.toBeInTheDocument();
  });

  it('groupAndFilterSaintPrayers and new Prayers hub helpers work cleanly', () => {
    const groups = createSaintPrayerGroupsFixture(2);
    expect(groupAndFilterSaintPrayers(groups, 'therese').map((g) => g.saint.slug)).toEqual([
      'therese',
    ]);
    expect(groupAndFilterSaintPrayers(groups, 'carmelite').map((g) => g.saint.slug)).toEqual([
      'therese',
    ]);
    expect(groupAndFilterSaintPrayers(groups, 'rosary')[0].prayers.map((p) => p.slug)).toEqual([
      'to-you-o-blessed-joseph',
    ]);

    expect(classifySaintPrayerKind('Traditional · Roman Missal')).toBe('missal');
    expect(classifySaintPrayerKind('Written by Saint Thomas Aquinas')).toBe('written');
    expect(classifySaintPrayerKind('Traditional · Pope Leo XIII')).toBe('written');
    expect(classifySaintPrayerKind('Prayer')).toBe('intercession');

    expect(
      filterDailyPrayers(createPrayersHubFixture().dailyPrayers, { category: 'devotion' }).map(
        (p) => p.slug,
      ),
    ).toEqual(['the-angelus']);
    expect(
      filterNovenas(createPrayersHubFixture().saintNovenas, 'therese').map((n) => n.id),
    ).toEqual(['sn-therese']);

    const flipped = [groups[1], groups[0]];
    expect(sortSaintPrayerGroupsForHub(flipped).map((g) => g.saint.slug)).toEqual([
      'joseph',
      'therese',
    ]);

    const indexed = buildSaintPrayerGroupSearchIndex([
      {
        saint: { name: 'Saint Test' },
        prayers: [
          { title: 'Collect', kind: 'Traditional · Roman Missal', note: null },
          { title: 'Own Prayer', kind: 'Written by Saint Test', note: null },
          { title: 'Intercession', kind: 'Prayer', note: null },
        ],
      },
    ]);
    expect(
      filterIndexedSaintPrayerGroupsByKind(indexed, '', 'missal')[0].prayers.map((p) => p.title),
    ).toEqual(['Collect']);
    expect(
      filterIndexedSaintPrayerGroupsByKind(indexed, '', 'intercession')[0].prayers.map(
        (p) => p.title,
      ),
    ).toEqual(['Intercession']);
    expect(
      filterIndexedSaintPrayerGroupsByKind(indexed, '', 'written')[0].prayers.map((p) => p.title),
    ).toEqual(['Own Prayer']);
  });
});

describe('Prayer OG preview & metadata safety', () => {
  const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://saintly.example';
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
  });

  it('treats [{ title: null, subtitle: null }] RPC rows for drafts/missing slugs as null and emits non-leaking noindex metadata', async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: [{ title: null, subtitle: null }],
      error: null,
    });
    const fakeSupabase = { rpc: rpcMock } as unknown as SupabaseClient<Database>;

    const preview = await loadPublicPrayerOgPreview(fakeSupabase, 'secret-draft-prayer');
    expect(rpcMock).toHaveBeenCalledWith('get_prayer_og_preview', {
      p_slug: 'secret-draft-prayer',
    });
    expect(preview).toBeNull();

    const meta = buildPrayerOgMetadata(preview, '/prayers/secret-draft-prayer');
    expect(meta.robots).toEqual({ index: false });
    expect(meta.title).toBe('SAINTLY');
    expect(String(meta.title)).not.toContain('secret-draft-prayer');
    expect(String(meta.description)).not.toContain('secret-draft-prayer');
    expect(meta.openGraph).toBeUndefined();
  });

  it('emits clean OG metadata for published daily and saint prayers', async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: [{ title: 'Memorare to Saint Joseph', subtitle: 'Saint Joseph' }],
      error: null,
    });
    const fakeSupabase = { rpc: rpcMock } as unknown as SupabaseClient<Database>;

    const preview = await loadPublicPrayerOgPreview(fakeSupabase, 'memorare', 'joseph');
    expect(rpcMock).toHaveBeenCalledWith('get_prayer_og_preview', {
      p_slug: 'memorare',
      p_saint_slug: 'joseph',
    });
    expect(preview).toEqual({
      title: 'Memorare to Saint Joseph',
      subtitle: 'Saint Joseph',
    });

    const meta = buildPrayerOgMetadata(preview, '/saints/joseph/prayers/memorare');
    expect(meta.title).toBe('Memorare to Saint Joseph');
    expect(meta.description).toBe('Memorare to Saint Joseph · Saint Joseph on SAINTLY.');
    expect(meta.openGraph).toMatchObject({
      title: 'Memorare to Saint Joseph · SAINTLY',
      type: 'article',
      url: 'https://saintly.example/saints/joseph/prayers/memorare',
    });
  });
});
