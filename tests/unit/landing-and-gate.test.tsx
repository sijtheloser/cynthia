import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingPage, SAINTLY_PILLARS } from '@/components/reader/LandingPage';
import { SignInGate } from '@/components/reader/SignInGate';

const mockGetCurrentUser = vi.fn();
const mockCookies = vi.fn();
const mockNotFound = vi.fn();
const mockCreateServerSupabaseClient = vi.fn();
const mockLoadTodayScreenData = vi.fn();
const mockLoadPublicSaintOgPreview = vi.fn();
const mockLoadSaintDetailData = vi.fn();
const mockLoadPublicPrayerOgPreview = vi.fn();
const mockLoadDailyPrayerReaderData = vi.fn();

vi.mock('next/headers', () => ({
  cookies: () => mockCookies(),
}));

vi.mock('next/navigation', () => ({
  notFound: () => mockNotFound(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

vi.mock('@/lib/auth/guards', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

vi.mock('@/lib/saints/queries', async () => {
  const actual = await vi.importActual<typeof import('@/lib/saints/queries')>(
    '@/lib/saints/queries',
  );
  return {
    ...actual,
    loadTodayScreenData: (...args: unknown[]) => mockLoadTodayScreenData(...args),
    loadPublicSaintOgPreview: (...args: unknown[]) => mockLoadPublicSaintOgPreview(...args),
    loadSaintDetailData: (...args: unknown[]) => mockLoadSaintDetailData(...args),
  };
});

vi.mock('@/lib/saints/prayer-queries', async () => {
  const actual = await vi.importActual<typeof import('@/lib/saints/prayer-queries')>(
    '@/lib/saints/prayer-queries',
  );
  return {
    ...actual,
    loadPublicPrayerOgPreview: (...args: unknown[]) => mockLoadPublicPrayerOgPreview(...args),
    loadDailyPrayerReaderData: (...args: unknown[]) => mockLoadDailyPrayerReaderData(...args),
  };
});

afterEach(() => {
  cleanup();
});

describe('LandingPage', () => {
  it('renders responsive max-w-[960px] container, 2x2 pillar grid, all 4 pillars, and accessible CTAs', () => {
    const { container } = render(<LandingPage />);

    const responsiveContainer = container.querySelector('.max-w-\\[960px\\]');
    expect(responsiveContainer).not.toBeNull();

    const pillarsSection = screen.getByRole('region', {
      name: /Four quiet companions for daily devotion/i,
    });
    const grid = pillarsSection.querySelector('.grid');
    expect(grid).not.toBeNull();
    expect(grid).toHaveClass('grid-cols-1', 'sm:grid-cols-2');

    expect(SAINTLY_PILLARS).toHaveLength(4);
    for (const pillar of SAINTLY_PILLARS) {
      expect(within(pillarsSection).getByText(pillar.title)).toBeInTheDocument();
      expect(within(pillarsSection).getByText(pillar.description)).toBeInTheDocument();
    }

    const createAccountLinks = screen.getAllByRole('link', { name: 'Create Account' });
    const signInLinks = screen.getAllByRole('link', { name: 'Sign In' });
    expect(createAccountLinks).toHaveLength(1);
    expect(signInLinks).toHaveLength(1);

    const createAccount = createAccountLinks[0];
    const signIn = signInLinks[0];

    expect(createAccount).toHaveAttribute('href', '/register');
    expect(createAccount).toHaveClass('min-h-[48px]', 'min-w-[44px]');
    expect(createAccount).toHaveStyle({
      background: 'var(--action)',
      color: 'var(--action-ink)',
    });

    expect(signIn).toHaveAttribute('href', '/login');
    expect(signIn).toHaveClass('min-h-[48px]', 'min-w-[44px]');
    expect(signIn).toHaveStyle({
      background: 'var(--surface)',
      color: 'var(--action-outline)',
    });
    expect(signIn.style.borderColor).toBe('var(--action-outline)');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Walk with the saints in daily prayer',
    );
  });

  it('preserves safe non-root nextPath in both auth CTA hrefs', () => {
    render(<LandingPage nextPath="/?date=2026-10-04" />);

    expect(screen.getByRole('link', { name: 'Create Account' })).toHaveAttribute(
      'href',
      '/register?next=%2F%3Fdate%3D2026-10-04',
    );
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login?next=%2F%3Fdate%3D2026-10-04',
    );
  });

  it.each(['//evil.com', '/register', '/login'])(
    'sanitizes unsafe or auth-loop nextPath (%s) back to clean auth routes',
    (unsafeNext) => {
      render(<LandingPage nextPath={unsafeNext} />);

      expect(screen.getByRole('link', { name: 'Create Account' })).toHaveAttribute(
        'href',
        '/register',
      );
      expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/login');
    },
  );
});

describe('SignInGate', () => {
  it('renders preview metadata, 4-pillar overview, >= 44px auth links, and zero inline auth controls', () => {
    const { container } = render(
      <SignInGate
        nextPath="/saints/francis"
        eyebrow="October 4"
        title="Sign in to read about Saint Francis of Assisi"
        subtitle="Deacon and Founder of the Friars Minor"
      />,
    );

    expect(screen.getByText('October 4')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Sign in to read about Saint Francis of Assisi',
    );
    expect(screen.getByText('Deacon and Founder of the Friars Minor')).toBeInTheDocument();

    const homeLink = screen.getByRole('link', { name: /SAINTLY/i });
    expect(homeLink).toHaveAttribute('href', '/');
    expect(homeLink).toHaveClass('min-h-[44px]');

    const signIn = screen.getByRole('link', { name: 'Sign In' });
    const createAccount = screen.getByRole('link', { name: 'Create Account' });

    expect(signIn).toHaveAttribute('href', '/login?next=%2Fsaints%2Ffrancis');
    expect(signIn).toHaveClass('min-h-[48px]', 'min-w-[44px]');
    expect(signIn).toHaveStyle({
      background: 'var(--action)',
      color: 'var(--action-ink)',
    });

    expect(createAccount).toHaveAttribute('href', '/register?next=%2Fsaints%2Ffrancis');
    expect(createAccount).toHaveClass('min-h-[48px]', 'min-w-[44px]');
    expect(createAccount).toHaveStyle({
      background: 'var(--surface)',
      color: 'var(--action-outline)',
    });
    expect(createAccount.style.borderColor).toBe('var(--action-outline)');

    for (const pillar of SAINTLY_PILLARS) {
      expect(screen.getByText(pillar.title)).toBeInTheDocument();
    }

    expect(container.querySelectorAll('input')).toHaveLength(0);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/continue with google/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/6-digit code/i)).not.toBeInTheDocument();
  });

  it('omits subtitle when null and sanitizes unsafe nextPath values', () => {
    render(
      <SignInGate
        nextPath="//evil.com/phish"
        eyebrow="Daily Prayer"
        title="Sign in to pray The Angelus"
        subtitle={null}
      />,
    );

    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Create Account' })).toHaveAttribute('href', '/register');
    expect(
      screen.queryByText(/Sign in or create a free SAINTLY account/i),
    ).not.toBeInTheDocument();
  });
});

describe('Unauthenticated reader RSC entry pages', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset();
    mockCookies.mockReset();
    mockNotFound.mockReset();
    mockCreateServerSupabaseClient.mockReset();
    mockLoadTodayScreenData.mockReset();
    mockLoadPublicSaintOgPreview.mockReset();
    mockLoadSaintDetailData.mockReset();
    mockLoadPublicPrayerOgPreview.mockReset();
    mockLoadDailyPrayerReaderData.mockReset();
  });

  it('TodayPage renders LandingPage when unauthenticated and never calls loadTodayScreenData', async () => {
    const mockSupabase = {};
    mockGetCurrentUser.mockResolvedValue({ supabase: mockSupabase, user: null });

    const { default: TodayPage } = await import('@/app/(reader)/(today)/page');

    const rootElement = await TodayPage({ searchParams: Promise.resolve({}) });
    render(rootElement);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Walk with the saints in daily prayer',
    );
    expect(screen.getByRole('link', { name: 'Create Account' })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/login');
    expect(mockLoadTodayScreenData).not.toHaveBeenCalled();
    expect(mockCookies).not.toHaveBeenCalled();

    cleanup();

    const datePreviewElement = await TodayPage({
      searchParams: Promise.resolve({ date: '2026-10-04' }),
    });
    render(datePreviewElement);

    expect(screen.getByRole('link', { name: 'Create Account' })).toHaveAttribute(
      'href',
      '/register?next=%2F%3Fdate%3D2026-10-04',
    );
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login?next=%2F%3Fdate%3D2026-10-04',
    );
    expect(mockLoadTodayScreenData).not.toHaveBeenCalled();
    expect(mockCookies).not.toHaveBeenCalled();
  });

  it('SaintDetailPage renders SignInGate with public preview metadata and never calls loadSaintDetailData', async () => {
    const mockSupabase = {};
    mockGetCurrentUser.mockResolvedValue({ supabase: mockSupabase, user: null });
    mockLoadPublicSaintOgPreview.mockResolvedValue({
      name: 'Saint Francis of Assisi',
      subtitle: 'Deacon and Founder of the Friars Minor',
      feast_month: 10,
      feast_day: 4,
      portrait_path: null,
    });

    const { default: SaintDetailPage } = await import('@/app/(reader)/saints/[slug]/(detail)/page');
    const element = await SaintDetailPage({ params: Promise.resolve({ slug: 'francis' }) });
    const { container } = render(element);

    expect(mockLoadPublicSaintOgPreview).toHaveBeenCalledWith(mockSupabase, 'francis');
    expect(mockLoadSaintDetailData).not.toHaveBeenCalled();

    expect(screen.getByText('October 4')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Sign in to read about Saint Francis of Assisi',
    );
    expect(screen.getByText('Deacon and Founder of the Friars Minor')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login?next=%2Fsaints%2Ffrancis',
    );
    expect(screen.getByRole('link', { name: 'Create Account' })).toHaveAttribute(
      'href',
      '/register?next=%2Fsaints%2Ffrancis',
    );
    expect(container.querySelectorAll('input')).toHaveLength(0);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('DailyPrayerPage renders SignInGate with public preview metadata and never calls loadDailyPrayerReaderData', async () => {
    const mockSupabase = {};
    mockGetCurrentUser.mockResolvedValue({ supabase: mockSupabase, user: null });
    mockLoadPublicPrayerOgPreview.mockResolvedValue({
      title: 'The Angelus',
      subtitle: 'Catholic Devotion',
    });

    const { default: DailyPrayerPage } = await import('@/app/(reader)/prayers/[slug]/page');
    const element = await DailyPrayerPage({ params: Promise.resolve({ slug: 'the-angelus' }) });
    const { container } = render(element);

    expect(mockLoadPublicPrayerOgPreview).toHaveBeenCalledWith(mockSupabase, 'the-angelus');
    expect(mockLoadDailyPrayerReaderData).not.toHaveBeenCalled();

    expect(screen.getByText('Catholic Devotion')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Sign in to pray The Angelus',
    );
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login?next=%2Fprayers%2Fthe-angelus',
    );
    expect(screen.getByRole('link', { name: 'Create Account' })).toHaveAttribute(
      'href',
      '/register?next=%2Fprayers%2Fthe-angelus',
    );
    expect(container.querySelectorAll('input')).toHaveLength(0);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
