import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountAvatarLink } from '@/components/reader/AccountAvatarLink';
import { ReaderPrefsSync } from '@/components/reader/ReaderPrefsSync';
import { SaintPortrait, getSaintPortraitUrl } from '@/components/reader/SaintPortrait';
import { TabBar, shouldShowReaderTabBar } from '@/components/reader/TabBar';
import { getReaderStepStorageKey } from '@/lib/offline/purge';
import {
  deriveActiveNovenas,
  formatCountdownLabel,
  formatLocalHeaderDate,
  formatPersonalGreeting,
  getGreetingForHour,
  pickDailyPrayerShortcut,
  pickUpcomingFeasts,
  type ActiveNovenaInputRow,
  type DailyPrayerShortcutItem,
} from '@/lib/saints/queries';

const mockUsePathname = vi.fn<() => string>();

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
}));

describe('shouldShowReaderTabBar', () => {
  it('shows the tab bar only on primary reader and saint story/prayer tabs', () => {
    expect(shouldShowReaderTabBar('/')).toBe(true);
    expect(shouldShowReaderTabBar('/saints')).toBe(true);
    expect(shouldShowReaderTabBar('/saints/francis')).toBe(true);
    expect(shouldShowReaderTabBar('/saints/francis/prayers')).toBe(true);
    expect(shouldShowReaderTabBar('/prayers')).toBe(true);
    expect(shouldShowReaderTabBar('/favourites')).toBe(true);

    expect(shouldShowReaderTabBar('/account')).toBe(false);
    expect(shouldShowReaderTabBar('/prayers/angelus')).toBe(false);
    expect(shouldShowReaderTabBar('/saints/francis/novena')).toBe(false);
    expect(shouldShowReaderTabBar('/saints/francis/prayers/canticle')).toBe(false);
    expect(shouldShowReaderTabBar(null)).toBe(false);
  });
});

describe('TabBar', () => {
  beforeEach(() => {
    mockUsePathname.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders all 4 tabs, marks the active tab with aria-current, and toggles #fav-badge visibility', () => {
    mockUsePathname.mockReturnValue('/');
    const { rerender, container } = render(<TabBar favouriteCount={0} />);

    const todayLink = screen.getByRole('link', { name: 'Today' });
    const saintsLink = screen.getByRole('link', { name: 'Saints' });
    const prayersLink = screen.getByRole('link', { name: 'Prayers' });
    const favouritesLink = screen.getByRole('link', { name: /Favourites/i });

    expect(todayLink).toHaveAttribute('href', '/');
    expect(saintsLink).toHaveAttribute('href', '/saints');
    expect(prayersLink).toHaveAttribute('href', '/prayers');
    expect(favouritesLink).toHaveAttribute('href', '/favourites');

    expect(todayLink).toHaveAttribute('aria-current', 'page');
    expect(saintsLink).not.toHaveAttribute('aria-current');

    const badgeWhenEmpty = container.querySelector('#fav-badge');
    expect(badgeWhenEmpty).toBeInTheDocument();
    expect(badgeWhenEmpty).toHaveAttribute('hidden');
    expect(badgeWhenEmpty).not.toBeVisible();

    mockUsePathname.mockReturnValue('/saints/francis/prayers');
    rerender(<TabBar favouriteCount={3} />);

    expect(screen.getByRole('link', { name: 'Saints' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current');

    const badgeWithCount = container.querySelector('#fav-badge');
    expect(badgeWithCount).not.toHaveAttribute('hidden');
    expect(badgeWithCount).toBeVisible();
    expect(badgeWithCount).toHaveTextContent('3');
  });

  it('renders nothing on hidden detail routes', () => {
    mockUsePathname.mockReturnValue('/saints/francis/novena');
    const { container } = render(<TabBar favouriteCount={2} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('SaintPortrait', () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co/';
  });

  afterEach(() => {
    cleanup();
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
  });

  it('builds Supabase public storage URLs safely and gates -thumb.jpg strictly on portraitHasThumb', () => {
    const uuidPath = '11111111-1111-4111-8111-111111111111.jpg';
    const uuidThumbPath = '11111111-1111-4111-8111-111111111111-thumb.jpg';

    expect(getSaintPortraitUrl('abc-123.jpg')).toBe(
      'https://example.supabase.co/storage/v1/object/public/saint-portraits/abc-123.jpg',
    );
    expect(getSaintPortraitUrl('/abc-123.jpg')).toBe(
      'https://example.supabase.co/storage/v1/object/public/saint-portraits/abc-123.jpg',
    );
    expect(getSaintPortraitUrl(uuidPath, { size: 'thumb', portraitHasThumb: true })).toBe(
      `https://example.supabase.co/storage/v1/object/public/saint-portraits/${uuidThumbPath}`,
    );
    expect(getSaintPortraitUrl(uuidPath, { size: 'thumb', portraitHasThumb: false })).toBe(
      `https://example.supabase.co/storage/v1/object/public/saint-portraits/${uuidPath}`,
    );
    expect(getSaintPortraitUrl(uuidPath, { size: 'thumb' })).toBe(
      `https://example.supabase.co/storage/v1/object/public/saint-portraits/${uuidPath}`,
    );
    expect(getSaintPortraitUrl(uuidPath, { size: 'hero', portraitHasThumb: true })).toBe(
      `https://example.supabase.co/storage/v1/object/public/saint-portraits/${uuidPath}`,
    );
    expect(getSaintPortraitUrl('therese.jpg', { size: 'thumb', portraitHasThumb: true })).toBe(
      'https://example.supabase.co/storage/v1/object/public/saint-portraits/therese.jpg',
    );
    expect(getSaintPortraitUrl(null)).toBeNull();
  });

  it('renders stripped honorific monogram, focal objectPosition, and falls back cleanly on image error', () => {
    const { container } = render(
      <SaintPortrait
        name="Saint Thérèse of Lisieux"
        portraitPath="therese.jpg"
        portraitAlt="Portrait of Saint Thérèse"
        portraitPosX={42}
        portraitPosY={18}
        priority
      />,
    );

    expect(container.textContent).toContain('T');

    const img = screen.getByAltText('Portrait of Saint Thérèse');
    expect(img).toHaveAttribute(
      'src',
      'https://example.supabase.co/storage/v1/object/public/saint-portraits/therese.jpg',
    );
    expect(img).toHaveAttribute('loading', 'eager');
    expect(img).toHaveStyle({ objectPosition: '42% 18%' });

    fireEvent.error(img);
    expect(screen.queryByAltText('Portrait of Saint Thérèse')).not.toBeInTheDocument();
    expect(container.textContent).toContain('T');
  });

  it('uses -thumb.jpg only when size="thumb" and portraitHasThumb=true, falling back to full .jpg before monogram', () => {
    const uuidPath = '22222222-2222-4222-8222-222222222222.jpg';
    const uuidThumbPath = '22222222-2222-4222-8222-222222222222-thumb.jpg';

    const { rerender } = render(
      <SaintPortrait
        name="Saint Joseph"
        portraitPath={uuidPath}
        portraitAlt="Portrait of Saint Joseph"
        size="thumb"
      />,
    );

    expect(screen.getByAltText('Portrait of Saint Joseph')).toHaveAttribute(
      'src',
      `https://example.supabase.co/storage/v1/object/public/saint-portraits/${uuidPath}`,
    );

    rerender(
      <SaintPortrait
        name="Saint Joseph"
        portraitPath={uuidPath}
        portraitAlt="Portrait of Saint Joseph"
        size="thumb"
        portraitHasThumb
      />,
    );

    const thumbImg = screen.getByAltText('Portrait of Saint Joseph');
    expect(thumbImg).toHaveAttribute(
      'src',
      `https://example.supabase.co/storage/v1/object/public/saint-portraits/${uuidThumbPath}`,
    );

    fireEvent.error(thumbImg);
    const fullImg = screen.getByAltText('Portrait of Saint Joseph');
    expect(fullImg).toHaveAttribute(
      'src',
      `https://example.supabase.co/storage/v1/object/public/saint-portraits/${uuidPath}`,
    );

    fireEvent.error(fullImg);
    expect(screen.queryByAltText('Portrait of Saint Joseph')).not.toBeInTheDocument();
  });
});

describe('ReaderPrefsSync', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.removeProperty('--reader-scale');
  });

  it('syncs --reader-scale, data-theme, theme-color meta, and user-scoped localStorage', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', {
      length: 0,
      key: () => null,
      removeItem: vi.fn(),
      setItem,
      getItem: () => null,
    });

    render(<ReaderPrefsSync userId="user-42" readerStep={3} themePref="dark" />);

    expect(document.documentElement.style.getPropertyValue('--reader-scale')).toBe('1.3');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(setItem).toHaveBeenCalledWith(getReaderStepStorageKey('user-42'), '3');
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
    expect(meta?.content).toBe('#081830');
  });
});

describe('Today query helpers', () => {
  it('pickDailyPrayerShortcut matches active bucket by sort_order/slug and falls back to common or null', () => {
    const prayers: DailyPrayerShortcutItem[] = [
      { id: '1', slug: 'night-prayer', title: 'Night Prayer', category: 'evening', kind: 'Liturgical', note: null, sort_order: 2, status: 'published' },
      { id: '2', slug: 'evening-offering', title: 'Evening Offering', category: 'evening', kind: 'Traditional', note: null, sort_order: 1, status: 'published' },
      { id: '3', slug: 'draft-morning', title: 'Draft Morning', category: 'morning', kind: 'Traditional', note: null, sort_order: 0, status: 'draft' },
      { id: '4', slug: 'our-father', title: 'Our Father', category: 'common', kind: 'Common', note: null, sort_order: 1, status: 'published' },
    ];

    expect(pickDailyPrayerShortcut(prayers, 'evening')?.slug).toBe('evening-offering');
    expect(pickDailyPrayerShortcut(prayers, 'morning')?.slug).toBe('our-father');
    expect(pickDailyPrayerShortcut(prayers, 'devotion')?.slug).toBe('our-father');
    expect(pickDailyPrayerShortcut([], 'morning')).toBeNull();
  });

  it('deriveActiveNovenas keeps 1..8 completed days or non-empty intention < 9, and excludes 0/blank and 9/9', () => {
    const rows: ActiveNovenaInputRow[] = [
      {
        saint_id: 's1',
        saintSlug: 'joseph',
        saintName: 'Saint Joseph',
        novenaTitle: 'Novena to Saint Joseph',
        completed_days: [true, true, false, false, false, false, false, false, false],
        intention: '  For my family  ',
      },
      {
        saint_id: 's2',
        saintSlug: 'anthony',
        saintName: 'Saint Anthony',
        novenaTitle: 'Novena to Saint Anthony',
        completed_days: [false, false, false, false, false, false, false, false, false],
        intention: 'Finding peace',
      },
      {
        saint_id: 's3',
        saintSlug: 'therese',
        saintName: 'Saint Thérèse',
        novenaTitle: 'Rose Novena',
        completed_days: [false, false, false, false, false, false, false, false, false],
        intention: '   ',
      },
      {
        saint_id: 's4',
        saintSlug: 'francis',
        saintName: 'Saint Francis',
        novenaTitle: 'Novena to Saint Francis',
        completed_days: [true, true, true, true, true, true, true, true, true],
        intention: 'Gratitude',
      },
    ];

    const derived = deriveActiveNovenas(rows);
    expect(derived).toHaveLength(2);
    expect(derived[0]).toMatchObject({
      saintId: 's1',
      completedCount: 2,
      nextDay: 3,
      intention: 'For my family',
    });
    expect(derived[1]).toMatchObject({
      kind: 'saint',
      saintId: 's2',
      completedCount: 0,
      nextDay: 1,
      intention: 'Finding peace',
    });

    const merged = deriveActiveNovenas([
      {
        kind: 'saint',
        saint_id: 's1',
        saintSlug: 'joseph',
        saintName: 'Saint Joseph',
        novenaTitle: 'Novena to Saint Joseph',
        completed_days: [true, false, false, false, false, false, false, false, false],
        intention: null,
        updated_at: '2026-03-18T08:00:00Z',
      },
      {
        kind: 'standalone',
        novena_id: 'n1',
        novenaSlug: 'sacred-heart',
        novenaTitle: 'Novena to the Sacred Heart',
        subtitle: 'Devotion to the Heart of Christ',
        completed_days: [true, true, false, false, false, false, false, false, false],
        intention: 'For peace',
        updated_at: '2026-03-19T09:00:00Z',
      },
    ]);

    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({
      kind: 'standalone',
      key: 'standalone:n1',
      href: '/prayers/novenas/sacred-heart',
      title: 'Novena to the Sacred Heart',
      subtitle: 'Devotion to the Heart of Christ',
      nextDay: 3,
      completedCount: 2,
      intention: 'For peace',
    });
    expect(merged[1]).toMatchObject({
      kind: 'saint',
      key: 'saint:s1',
      href: '/saints/joseph/novena',
      title: 'Novena to Saint Joseph',
      subtitle: 'Saint Joseph',
      nextDay: 2,
      completedCount: 1,
    });
  });

  it('pickUpcomingFeasts excludes Today hero and selects strictly future feasts sorted by daysUntil', () => {
    const saints = [
      { id: 'hero', slug: 'joseph', feast_month: 3, feast_day: 19 },
      { id: 'same-day-co', slug: 'joseph-co', feast_month: 3, feast_day: 19 },
      { id: 'tomorrow', slug: 'cuthbert', feast_month: 3, feast_day: 20 },
      { id: 'later', slug: 'francis', feast_month: 10, feast_day: 4 },
      { id: 'next-year', slug: 'patrick', feast_month: 3, feast_day: 17 },
    ];

    const upcoming = pickUpcomingFeasts(saints, 'hero', { year: 2026, month: 3, day: 19 }, 5);
    expect(upcoming.map((item) => [item.saint.id, item.daysUntil])).toEqual([
      ['tomorrow', 1],
      ['later', 199],
      ['next-year', 363],
    ]);
    expect(formatCountdownLabel(1)).toBe('Feast day tomorrow');
    expect(formatCountdownLabel(14)).toBe('Feast in 14 days');
    expect(formatLocalHeaderDate({ year: 2026, month: 3, day: 19 })).toEqual({
      weekday: 'Thursday',
      dateLabel: '19 March',
    });
    expect(getGreetingForHour(9)).toBe('Good morning');
    expect(getGreetingForHour(14)).toBe('Good afternoon');
    expect(getGreetingForHour(20)).toBe('Good evening');
  });

  it('formatPersonalGreeting formats time-of-day greetings with firstName, displayName fallback, or blank fallback', () => {
    expect(formatPersonalGreeting(8, 'Maria')).toBe('Good morning, Maria');
    expect(formatPersonalGreeting(14, '  Joseph  ')).toBe('Good afternoon, Joseph');
    expect(formatPersonalGreeting(21, 'Thérèse')).toBe('Good evening, Thérèse');
    expect(formatPersonalGreeting(9, '', 'Clara Vega')).toBe('Good morning, Clara');
    expect(formatPersonalGreeting(15, '', null)).toBe('Good afternoon');
    expect(formatPersonalGreeting(22, '   ', '   ')).toBe('Good evening');
  });
});

describe('AccountAvatarLink', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders 1-2 uppercase initials with >= 44x44px tap target and falls back to profile icon when blank', () => {
    const { rerender } = render(
      <AccountAvatarLink firstName="Maria" lastName="Santos" displayName="Maria Santos" />,
    );

    const link = screen.getByRole('link', { name: 'Account and settings for Maria Santos' });
    expect(link).toHaveAttribute('href', '/account');
    expect(link).toHaveClass('h-11', 'w-11', 'min-h-[44px]', 'min-w-[44px]');
    expect(screen.getByTestId('account-avatar-initials')).toHaveTextContent('MS');
    expect(screen.queryByTestId('account-avatar-fallback')).not.toBeInTheDocument();

    rerender(<AccountAvatarLink firstName="Elena" lastName="" displayName={null} />);
    expect(screen.getByRole('link', { name: 'Account and settings for Elena' })).toBeInTheDocument();
    expect(screen.getByTestId('account-avatar-initials')).toHaveTextContent('E');

    rerender(<AccountAvatarLink firstName="" lastName="" displayName={null} />);
    expect(screen.getByRole('link', { name: 'Account and settings' })).toBeInTheDocument();
    expect(screen.queryByTestId('account-avatar-initials')).not.toBeInTheDocument();
    expect(screen.getByTestId('account-avatar-fallback')).toBeInTheDocument();
  });
});
