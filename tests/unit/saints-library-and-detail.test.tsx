import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SaintDetailView } from '@/components/reader/SaintDetailView';
import { SaintsLibraryClient } from '@/components/reader/SaintsLibraryClient';
import {
  deriveInitialLetters,
  getSaintInitialLetter,
  getSaintSortKey,
  groupSaintsByMonth,
  sortSaintsForBrowseMode,
} from '@/lib/saints/catalog-helpers';
import { loadPublicStandaloneNovenaOgPreview } from '@/lib/saints/novena-queries';
import { loadPublicPrayerOgPreview } from '@/lib/saints/prayer-queries';
import {
  buildSaintOgMetadata,
  derivePatronageTags,
  filterSaintsCatalog,
  loadPublicSaintOgPreview,
  type PublicSaintOgPreview,
  type SaintDetailData,
  type SaintLibraryItem,
} from '@/lib/saints/queries';
import type { Database } from '@/lib/supabase/database.types';

const mockRouterRefresh = vi.fn();
const mockToggleSaintFavouriteAction = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRouterRefresh,
  }),
}));

vi.mock('@/app/(reader)/saints/actions', () => ({
  toggleSaintFavouriteAction: (...args: unknown[]) => mockToggleSaintFavouriteAction(...args),
}));

const CATALOG_FIXTURE: SaintLibraryItem[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    slug: 'joseph',
    name: 'Saint Joseph',
    subtitle: 'Foster-father of Jesus and Spouse of Mary',
    feast_month: 3,
    feast_day: 19,
    rank: 'Solemnity',
    patron_of: ['Universal Church', 'Fathers', 'Workers'],
    teaser: 'Guardian of the Holy Family.',
    portrait_path: null,
    portrait_alt: 'Portrait of Saint Joseph',
    portrait_pos_x: 50,
    portrait_pos_y: 20,
    tint_primary: '#0a2a59',
    tint_secondary: '#1c4478',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    slug: 'anthony',
    name: 'Saint Anthony of Padua',
    subtitle: 'Franciscan friar and Doctor of the Church',
    feast_month: 6,
    feast_day: 13,
    rank: 'Memorial',
    patron_of: ['Lost articles', 'Travellers', 'The poor'],
    teaser: 'Preacher of the Gospel.',
    portrait_path: null,
    portrait_alt: 'Portrait of Saint Anthony',
    portrait_pos_x: 50,
    portrait_pos_y: 20,
    tint_primary: '#0a2a59',
    tint_secondary: '#1c4478',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    slug: 'therese',
    name: 'Saint Thérèse of Lisieux',
    subtitle: 'The Little Flower of Jesus',
    feast_month: 10,
    feast_day: 1,
    rank: 'Memorial',
    patron_of: ['Missions', 'Florists'],
    teaser: 'Teacher of the Little Way.',
    portrait_path: null,
    portrait_alt: 'Portrait of Saint Thérèse',
    portrait_pos_x: 50,
    portrait_pos_y: 20,
    tint_primary: '#0a2a59',
    tint_secondary: '#1c4478',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    slug: 'patrick',
    name: 'Saint Patrick',
    subtitle: 'Apostle of Ireland',
    feast_month: 3,
    feast_day: 17,
    rank: 'Memorial',
    patron_of: ['Ireland', 'Workers'],
    teaser: 'Missionary bishop.',
    portrait_path: null,
    portrait_alt: 'Portrait of Saint Patrick',
    portrait_pos_x: 50,
    portrait_pos_y: 20,
    tint_primary: '#0a2a59',
    tint_secondary: '#1c4478',
  },
];

function createSaintDetailFixture(overrides: Partial<SaintDetailData> = {}): SaintDetailData {
  return {
    saint: {
      ...CATALOG_FIXTURE[0],
      background: 'Joseph was a carpenter of Nazareth.',
      lived: '1st century',
      honours: 'Patron of the Universal Church',
      life: [
        'He guarded Jesus and Mary with quiet fidelity.',
        'He taught Jesus the craft of carpentry in Nazareth.',
      ],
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
    commonPrayers: [
      {
        id: 'c1',
        slug: 'our-father',
        title: 'Our Father',
        kind: 'Common',
        note: 'The Lord’s Prayer',
      },
    ],
    ...overrides,
  };
}

describe('Saints catalog helpers & OG metadata', () => {
  const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://saintly.example';
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
  });

  it('derives sorted unique patronage tags and filters by query, diacritics, feast date, month, and patronage', () => {
    const tags = derivePatronageTags(CATALOG_FIXTURE);
    expect(tags).toEqual([
      'Fathers',
      'Florists',
      'Ireland',
      'Lost articles',
      'Missions',
      'The poor',
      'Travellers',
      'Universal Church',
      'Workers',
    ]);

    expect(filterSaintsCatalog(CATALOG_FIXTURE, { query: 'lost' }).map((s) => s.slug)).toEqual([
      'anthony',
    ]);
    expect(filterSaintsCatalog(CATALOG_FIXTURE, { query: '19 March' }).map((s) => s.slug)).toEqual([
      'joseph',
    ]);
    expect(filterSaintsCatalog(CATALOG_FIXTURE, { query: 'Mar 19' }).map((s) => s.slug)).toEqual([
      'joseph',
    ]);
    expect(filterSaintsCatalog(CATALOG_FIXTURE, { query: 'therese' }).map((s) => s.slug)).toEqual([
      'therese',
    ]);
    expect(
      filterSaintsCatalog(CATALOG_FIXTURE, { month: 3, patronage: 'Workers' }).map((s) => s.slug),
    ).toEqual(['joseph', 'patrick']);
    expect(
      filterSaintsCatalog(CATALOG_FIXTURE, { month: 3, patronage: 'Fathers' }).map((s) => s.slug),
    ).toEqual(['joseph']);
  });

  it('builds OG metadata with fallback description chain and non-leaking null handling', () => {
    const basePreview: PublicSaintOgPreview = {
      slug: 'joseph',
      name: 'Saint Joseph',
      subtitle: 'Foster-father of Jesus',
      feast_month: 3,
      feast_day: 19,
      teaser: 'Silent guardian of the Holy Family.',
      fallback_excerpt: 'Joseph was a carpenter of Nazareth.',
      message_quote: 'Trust God in silence.',
      message_source: 'Tradition',
      portrait_path: null,
      tint_primary: '#0a2a59',
      tint_secondary: '#1c4478',
    };

    const quoteMeta = buildSaintOgMetadata(basePreview, 'joseph');
    expect(quoteMeta.title).toBe('Saint Joseph');
    expect(quoteMeta.description).toBe('“Trust God in silence.” — Saint Joseph');
    expect(quoteMeta.openGraph).toMatchObject({
      title: 'Saint Joseph · SAINTLY',
      type: 'article',
      url: 'https://saintly.example/saints/joseph',
      images: [
        {
          url: 'https://saintly.example/api/og/saint/joseph',
          width: 1200,
          height: 630,
          alt: 'Saint Joseph',
        },
      ],
    });
    expect(quoteMeta.twitter).toMatchObject({
      card: 'summary_large_image',
      images: ['https://saintly.example/api/og/saint/joseph'],
    });

    const teaserMeta = buildSaintOgMetadata({ ...basePreview, message_quote: null }, 'joseph');
    expect(teaserMeta.description).toBe('Silent guardian of the Holy Family.');

    const excerptMeta = buildSaintOgMetadata(
      { ...basePreview, message_quote: null, teaser: null },
      'joseph',
    );
    expect(excerptMeta.description).toBe('Joseph was a carpenter of Nazareth.');

    const hiddenMeta = buildSaintOgMetadata(null, 'secret-draft');
    expect(hiddenMeta.robots).toEqual({ index: false });
    expect(String(hiddenMeta.title)).not.toContain('secret-draft');
    expect(String(hiddenMeta.description)).not.toContain('secret-draft');
  });

  it('strips honorifics for A-Z sorting, preserves Our Lady under O, groups populated months circularly, and sorts Upcoming', () => {
    expect(getSaintSortKey('Saint Thérèse of Lisieux')).toBe('therese of lisieux');
    expect(getSaintSortKey('Saints Timothy and Titus')).toBe('timothy and titus');
    expect(getSaintSortKey('The Conversion of Saint Paul')).toBe('conversion of saint paul');
    expect(getSaintSortKey('Blessed Pier Giorgio Frassati')).toBe('pier giorgio frassati');
    expect(getSaintSortKey('Our Lady of Guadalupe')).toBe('our lady of guadalupe');

    expect(getSaintInitialLetter('Saint Anthony of Padua')).toBe('A');
    expect(getSaintInitialLetter('Saints Timothy and Titus')).toBe('T');
    expect(getSaintInitialLetter('Our Lady of Guadalupe')).toBe('O');

    const extra: SaintLibraryItem[] = [
      ...CATALOG_FIXTURE,
      {
        id: '55555555-5555-4555-8555-555555555555',
        slug: 'our-lady-of-guadalupe',
        name: 'Our Lady of Guadalupe',
        subtitle: 'Patroness of the Americas',
        feast_month: 12,
        feast_day: 12,
        rank: 'Feast',
        patron_of: ['Americas'],
        teaser: 'Apparition at Tepeyac.',
        portrait_path: null,
        portrait_alt: 'Our Lady of Guadalupe',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      },
      {
        id: '66666666-6666-4666-8666-666666666666',
        slug: 'timothy-and-titus',
        name: 'Saints Timothy and Titus',
        subtitle: 'Companions of Saint Paul',
        feast_month: 1,
        feast_day: 26,
        rank: 'Memorial',
        patron_of: ['Bishops'],
        teaser: 'Faithful pastors.',
        portrait_path: null,
        portrait_alt: 'Saints Timothy and Titus',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      },
    ];

    // Circularly ordered from December: Dec -> Jan -> Mar -> Jun -> Oct (empty months omitted)
    const groups = groupSaintsByMonth(extra, 12);
    expect(groups.map((g) => g.month)).toEqual([12, 1, 3, 6, 10]);
    expect(groups[2].saints.map((s) => s.slug)).toEqual(['patrick', 'joseph']);

    const upcoming = sortSaintsForBrowseMode(extra, 'upcoming', { year: 2026, month: 3, day: 19 });
    expect(upcoming.map((s) => s.slug)).toEqual([
      'joseph',
      'anthony',
      'therese',
      'our-lady-of-guadalupe',
      'timothy-and-titus',
      'patrick',
    ]);

    const az = sortSaintsForBrowseMode(extra, 'az', { year: 2026, month: 3, day: 19 });
    expect(az.map((s) => s.slug)).toEqual([
      'anthony',
      'joseph',
      'our-lady-of-guadalupe',
      'patrick',
      'therese',
      'timothy-and-titus',
    ]);
    expect(deriveInitialLetters(extra)).toEqual(['A', 'J', 'O', 'P', 'T']);
  });
});

describe('SaintsLibraryClient', () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('defaults to collapsible By Month view, expands only active/first populated month, and searches across collapsed months', () => {
    render(
      <SaintsLibraryClient
        saints={CATALOG_FIXTURE}
        favouriteSaintIds={[CATALOG_FIXTURE[0].id]}
        activeDate={{ year: 2026, month: 3, day: 19 }}
      />,
    );

    // Populated months only: Mar (expanded, current), Jun (collapsed), Oct (collapsed)
    const marBtn = screen.getByRole('button', { name: /March.*This month.*2 saints/i });
    const junBtn = screen.getByRole('button', { name: /June.*1 saint/i });
    const octBtn = screen.getByRole('button', { name: /October.*1 saint/i });
    expect(marBtn).toHaveAttribute('aria-expanded', 'true');
    expect(junBtn).toHaveAttribute('aria-expanded', 'false');
    expect(octBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /January/i })).not.toBeInTheDocument();

    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByLabelText('In your favourites')).toBeInTheDocument();
    expect(screen.getByText('Saint Joseph')).toBeInTheDocument();
    expect(screen.getByText('Saint Patrick')).toBeInTheDocument();
    expect(screen.queryByText('Saint Anthony of Padua')).not.toBeInTheDocument();
    expect(screen.queryByText('Saint Thérèse of Lisieux')).not.toBeInTheDocument();

    // Expanding June reveals Saint Anthony
    fireEvent.click(junBtn);
    expect(junBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Saint Anthony of Padua')).toBeInTheDocument();

    // Searching finds Saint Thérèse even though October is collapsed
    const searchInput = screen.getByLabelText('Search saints by name, feast day, or patronage');
    fireEvent.change(searchInput, { target: { value: 'therese' } });

    expect(screen.getByText('Saint Thérèse of Lisieux')).toBeInTheDocument();
    expect(screen.queryByText('Saint Joseph')).not.toBeInTheDocument();
    expect(screen.getByText('1 matching saint')).toBeInTheDocument();

    // Search by feast date & patronage across collapsed months
    fireEvent.change(searchInput, { target: { value: 'lost' } });
    expect(screen.getByText('Saint Anthony of Padua')).toBeInTheDocument();
    expect(screen.queryByText('Saint Thérèse of Lisieux')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '19 March' } });
    expect(screen.getByText('Saint Joseph')).toBeInTheDocument();

    // Clearing search returns to By Month view cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('button', { name: /March.*This month.*2 saints/i })).toBeInTheDocument();

    // Patronage drawer filters cross-month and clears via Clear filters / Clear all
    fireEvent.click(screen.getByRole('button', { name: 'Patronage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Missions' }));
    expect(screen.getByText('Saint Thérèse of Lisieux')).toBeInTheDocument();
    expect(screen.queryByText('Saint Joseph')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove patronage filter Missions' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByText('Saint Joseph')).toBeInTheDocument();
  });

  it('caps expanded By Month sections at 12 saints with Show all N in [Month]', () => {
    const januarySaints: SaintLibraryItem[] = Array.from({ length: 16 }, (_, index) => {
      const day = index + 1;
      const num = String(day).padStart(2, '0');
      return {
        id: `30000000-0000-4000-8000-${String(day).padStart(12, '0')}`,
        slug: `jan-saint-${num}`,
        name: `Saint January ${num}`,
        subtitle: `Witness ${num}`,
        feast_month: 1,
        feast_day: day,
        rank: 'Memorial',
        patron_of: ['Faith'],
        teaser: `Teaser ${num}.`,
        portrait_path: null,
        portrait_alt: 'Portrait',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      };
    });

    render(
      <SaintsLibraryClient
        saints={januarySaints}
        favouriteSaintIds={[]}
        activeDate={{ year: 2026, month: 1, day: 1 }}
      />,
    );

    const catalogSection = screen.getByRole('region', { name: 'Saints catalog' });
    expect(within(catalogSection).getAllByRole('listitem')).toHaveLength(12);
    expect(screen.queryByText('Saint January 13')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show all 16 in January' }));
    expect(within(catalogSection).getAllByRole('listitem')).toHaveLength(16);
    expect(screen.getByText('Saint January 16')).toBeInTheDocument();
  });

  it('paginates Upcoming and A-Z flat lists at 15 per page, strips honorifics for A-Z letters, and resets pagination on filter change', () => {
    const largeCatalog: SaintLibraryItem[] = Array.from({ length: 20 }, (_, index) => {
      const num = String(index + 1).padStart(2, '0');
      return {
        id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        slug: `catalog-saint-${num}`,
        name: index === 0 ? 'Saint Alpha' : index === 1 ? 'Saints Zeta' : `Saint Beta ${num}`,
        subtitle: `Witness ${num}`,
        feast_month: index < 18 ? 3 : 7,
        feast_day: (index % 28) + 1,
        rank: 'Memorial',
        patron_of: index < 17 ? ['Universal Faith'] : ['Other Cause'],
        teaser: `Teaser for saint ${num}.`,
        portrait_path: null,
        portrait_alt: `Portrait of Saint Catalog ${num}`,
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      };
    });

    render(
      <SaintsLibraryClient
        saints={largeCatalog}
        favouriteSaintIds={[]}
        activeDate={{ year: 2026, month: 3, day: 1 }}
      />,
    );

    // Switch to Upcoming mode (paginated at 15)
    fireEvent.click(screen.getByRole('button', { name: 'Upcoming' }));
    const catalogSection = screen.getByRole('region', { name: 'Saints catalog' });
    expect(within(catalogSection).getAllByRole('listitem')).toHaveLength(15);
    expect(screen.getByText('Showing 15 of 20 saints')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show more saints' }));
    expect(within(catalogSection).getAllByRole('listitem')).toHaveLength(20);
    expect(screen.queryByRole('button', { name: 'Show more saints' })).not.toBeInTheDocument();

    // Opening Patronage tray and choosing Universal Faith resets visible count back to 15
    fireEvent.click(screen.getByRole('button', { name: 'Patronage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Universal Faith' }));
    expect(within(catalogSection).getAllByRole('listitem')).toHaveLength(15);
    expect(screen.getByText('Showing 15 of 17 matching saints')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));

    // Switch to A-Z mode and verify honorific-stripped letter strip
    fireEvent.click(screen.getByRole('button', { name: 'A–Z' }));
    const letterGroup = screen.getByRole('group', { name: 'Filter by letter' });
    expect(within(letterGroup).getByRole('button', { name: 'A' })).toBeInTheDocument();
    expect(within(letterGroup).getByRole('button', { name: 'B' })).toBeInTheDocument();
    expect(within(letterGroup).getByRole('button', { name: 'Z' })).toBeInTheDocument();
    expect(within(letterGroup).queryByRole('button', { name: 'S' })).not.toBeInTheDocument();

    fireEvent.click(within(letterGroup).getByRole('button', { name: 'Z' }));
    expect(within(catalogSection).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Saints Zeta')).toBeInTheDocument();
  });

  it('caps patronage chips to top 15 inside the collapsible tray while keeping an active non-top-15 chip visible', () => {
    const topTags = Array.from({ length: 15 }, (_, idx) => `TopTag ${String(idx + 1).padStart(2, '0')}`);
    const rareTags = ['RareTag 16', 'RareTag 17', 'RareTag 18'];

    const saintsWithManyPatronages: SaintLibraryItem[] = [
      ...topTags.flatMap((tag, idx) =>
        [0, 1].map((dup) => ({
          id: `10000000-0000-4000-8000-${String(idx * 2 + dup + 1).padStart(12, '0')}`,
          slug: `top-saint-${idx + 1}-${dup + 1}`,
          name: `Saint Top ${idx + 1}-${dup + 1}`,
          subtitle: null,
          feast_month: 5,
          feast_day: (idx % 28) + 1,
          rank: 'Memorial',
          patron_of: [tag],
          teaser: null,
          portrait_path: null,
          portrait_alt: 'Portrait',
          portrait_pos_x: 50,
          portrait_pos_y: 20,
          tint_primary: '#0a2a59',
          tint_secondary: '#1c4478',
        })),
      ),
      ...rareTags.map((tag, idx) => ({
        id: `20000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
        slug: `rare-saint-${idx + 1}`,
        name: `Saint Rare ${idx + 1}`,
        subtitle: null,
        feast_month: 9,
        feast_day: idx + 1,
        rank: 'Memorial',
        patron_of: [tag],
        teaser: null,
        portrait_path: null,
        portrait_alt: 'Portrait',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
      })),
    ];

    render(
      <SaintsLibraryClient
        saints={saintsWithManyPatronages}
        favouriteSaintIds={[]}
        activeDate={{ year: 2026, month: 5, day: 1 }}
      />,
    );

    // Tray starts collapsed
    const patronageToggle = screen.getByRole('button', { name: 'Patronage' });
    expect(patronageToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: 'Filter by patronage' })).not.toBeInTheDocument();

    fireEvent.click(patronageToggle);
    expect(patronageToggle).toHaveAttribute('aria-expanded', 'true');

    const patronageGroup = screen.getByRole('group', { name: 'Filter by patronage' });
    // All patronages + 15 top tags + Show all patronages = 17 buttons
    expect(within(patronageGroup).getAllByRole('button')).toHaveLength(17);
    expect(within(patronageGroup).getByRole('button', { name: 'TopTag 01' })).toBeInTheDocument();
    expect(within(patronageGroup).getByRole('button', { name: 'TopTag 15' })).toBeInTheDocument();
    expect(within(patronageGroup).queryByRole('button', { name: 'RareTag 16' })).not.toBeInTheDocument();

    const expandBtn = within(patronageGroup).getByRole('button', { name: 'Show all patronages' });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandBtn);

    const collapseBtn = within(patronageGroup).getByRole('button', { name: 'Show fewer patronages' });
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(patronageGroup).getAllByRole('button')).toHaveLength(20);

    // Activate RareTag 17, then collapse back: RareTag 17 must remain visible & pressed
    fireEvent.click(within(patronageGroup).getByRole('button', { name: 'RareTag 17' }));
    fireEvent.click(collapseBtn);

    expect(within(patronageGroup).queryByRole('button', { name: 'RareTag 16' })).not.toBeInTheDocument();
    const activeRareChip = within(patronageGroup).getByRole('button', { name: 'RareTag 17' });
    expect(activeRareChip).toBeInTheDocument();
    expect(activeRareChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Saint Rare 2')).toBeInTheDocument();
    expect(screen.queryByText('Saint Rare 1')).not.toBeInTheDocument();
  });

  it('hydrates initialFilters cleanly for Back-navigation URL state', () => {
    render(
      <SaintsLibraryClient
        saints={CATALOG_FIXTURE}
        favouriteSaintIds={[]}
        activeDate={{ year: 2026, month: 3, day: 19 }}
        initialFilters={{ view: 'az', letter: 'T' }}
      />,
    );

    expect(screen.getByRole('button', { name: 'A–Z' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Saint Thérèse of Lisieux')).toBeInTheDocument();
    expect(screen.queryByText('Saint Joseph')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove letter filter T' })).toBeInTheDocument();
  });
});

describe('SaintDetailView', () => {
  beforeEach(() => {
    mockRouterRefresh.mockReset();
    mockToggleSaintFavouriteAction.mockReset();
    mockToggleSaintFavouriteAction.mockResolvedValue({ ok: true, saved: true });
  });

  afterEach(() => {
    cleanup();
  });

  it('hides Prayers & Novenas tab and after-read pray CTA when saint has 0 prayers and no novena', () => {
    const detail = createSaintDetailFixture({
      prayers: [],
      novena: null,
      saint: {
        ...createSaintDetailFixture().saint,
        lived: null,
        honours: 'Universal Patron',
        patron_of: [],
      },
    });

    const { container } = render(<SaintDetailView detail={detail} activeTab="story" />);

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Prayers and novenas/i })).not.toBeInTheDocument();

    expect(screen.getByText('Feast day')).toBeInTheDocument();
    expect(screen.getByText('Honours')).toBeInTheDocument();
    expect(screen.getByText('Universal Patron')).toBeInTheDocument();
    expect(screen.queryByText('Lived')).not.toBeInTheDocument();
    expect(screen.queryByText('Patron of')).not.toBeInTheDocument();

    const proseBlocks = container.querySelectorAll('.prose');
    expect(proseBlocks.length).toBeGreaterThan(0);
    expect(proseBlocks[0].textContent).toContain('Joseph was a carpenter of Nazareth.');
  });

  it('hides empty honours while showing prayers/novena subsections independently on activeTab="prayers"', () => {
    const prayersOnly = createSaintDetailFixture({
      novena: null,
      saint: {
        ...createSaintDetailFixture().saint,
        honours: null,
      },
    });

    const { rerender } = render(<SaintDetailView detail={prayersOnly} activeTab="prayers" />);

    expect(screen.queryByText('Honours')).not.toBeInTheDocument();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Prayers' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Novena' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Prayer to Saint Joseph/i })).toHaveAttribute(
      'href',
      '/saints/joseph/prayers/prayer-to-st-joseph',
    );
    expect(screen.getByRole('link', { name: /Our Father/i })).toHaveAttribute(
      'href',
      '/prayers/our-father',
    );

    const novenaOnly = createSaintDetailFixture({
      prayers: [],
    });
    rerender(<SaintDetailView detail={novenaOnly} activeTab="prayers" />);

    expect(screen.queryByRole('heading', { name: 'Prayers' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Novena' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '2 of 9 days prayed' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Novena to Saint Joseph/i })).toHaveAttribute(
      'href',
      '/saints/joseph/novena',
    );
  });

  it('toggles favourite via Server Action without redundant router.refresh() and rolls back on failure', async () => {
    const detail = createSaintDetailFixture();
    render(<SaintDetailView detail={detail} activeTab="story" />);

    const heartBtn = screen.getByRole('button', { name: 'Save Saint Joseph to favourites' });
    fireEvent.click(heartBtn);

    await waitFor(() => {
      expect(mockToggleSaintFavouriteAction).toHaveBeenCalledWith({
        saintId: detail.saint.id,
        saintSlug: 'joseph',
      });
    });
    expect(mockRouterRefresh).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Remove Saint Joseph from favourites' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    mockToggleSaintFavouriteAction.mockResolvedValueOnce({
      ok: false,
      error: 'Could not update favourites.',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Saint Joseph from favourites' }));

    await waitFor(() => {
      expect(mockToggleSaintFavouriteAction).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole('button', { name: 'Remove Saint Joseph from favourites' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(mockRouterRefresh).not.toHaveBeenCalled();
  });
});

describe('Public OG preview loaders resilience', () => {
  it('skips RPC for invalid slugs and degrades via console.warn (never console.error) on empty-code transport errors or throws', async () => {
    const rpc = vi.fn();
    const fakeSupabase = { rpc } as unknown as SupabaseClient<Database>;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      // Invalid non-slug paths return null without hitting RPC
      expect(await loadPublicSaintOgPreview(fakeSupabase, 'favicon.ico')).toBeNull();
      expect(await loadPublicPrayerOgPreview(fakeSupabase, '')).toBeNull();
      expect(await loadPublicPrayerOgPreview(fakeSupabase, 'valid-slug', '../bad')).toBeNull();
      expect(await loadPublicStandaloneNovenaOgPreview(fakeSupabase, 'NOT_A_SLUG')).toBeNull();
      expect(rpc).not.toHaveBeenCalled();

      // Empty-code transport error (e.g. Kong unreachable) warns with message and never calls console.error
      rpc.mockResolvedValue({
        data: null,
        error: { code: '', message: 'TypeError: fetch failed' },
      });

      expect(await loadPublicSaintOgPreview(fakeSupabase, 'francis')).toBeNull();
      expect(await loadPublicPrayerOgPreview(fakeSupabase, 'the-angelus')).toBeNull();
      expect(
        await loadPublicStandaloneNovenaOgPreview(fakeSupabase, 'sacred-heart-of-jesus'),
      ).toBeNull();

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        'loadPublicSaintOgPreview failed',
        'TypeError: fetch failed',
      );
      expect(warnSpy).toHaveBeenCalledWith(
        'loadPublicPrayerOgPreview failed',
        'TypeError: fetch failed',
      );
      expect(warnSpy).toHaveBeenCalledWith(
        'loadPublicStandaloneNovenaOgPreview failed',
        'TypeError: fetch failed',
      );

      // Thrown network error also degrades cleanly without console.error
      warnSpy.mockClear();
      rpc.mockRejectedValue(new Error('ECONNREFUSED'));

      expect(await loadPublicSaintOgPreview(fakeSupabase, 'joseph')).toBeNull();
      expect(await loadPublicPrayerOgPreview(fakeSupabase, 'our-father')).toBeNull();
      expect(await loadPublicStandaloneNovenaOgPreview(fakeSupabase, 'holy-spirit')).toBeNull();

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith('loadPublicSaintOgPreview failed', 'ECONNREFUSED');
      expect(warnSpy).toHaveBeenCalledWith('loadPublicPrayerOgPreview failed', 'ECONNREFUSED');
      expect(warnSpy).toHaveBeenCalledWith(
        'loadPublicStandaloneNovenaOgPreview failed',
        'ECONNREFUSED',
      );
    } finally {
      warnSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });
});
