import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SaintDetailView } from '@/components/reader/SaintDetailView';
import type { SaintDetailData } from '@/lib/saints/queries';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

vi.mock('@/app/(reader)/saints/actions', () => ({
  toggleSaintFavouriteAction: vi.fn().mockResolvedValue({ ok: true, saved: true }),
}));

function createSaintDetailFixture(messageQuote: string | null): SaintDetailData {
  return {
    saint: {
      id: '11111111-1111-4111-8111-111111111111',
      slug: 'joseph',
      name: 'Saint Joseph',
      subtitle: 'Foster-father of Jesus and Spouse of Mary',
      feast_month: 3,
      feast_day: 19,
      rank: 'Solemnity',
      lived: '1st century',
      patron_of: ['Universal Church', 'Fathers'],
      honours: 'Patron of the Universal Church',
      teaser: 'Guardian of the Holy Family.',
      background: 'Joseph was a carpenter of Nazareth.',
      life: ['He guarded Jesus and Mary with quiet fidelity.'],
      message_quote: messageQuote,
      message_source: messageQuote ? 'Christian tradition' : null,
      message_text: messageQuote ? 'Fidelity in ordinary duties becomes prayer.' : null,
      portrait_path: null,
      portrait_alt: 'Portrait of Saint Joseph',
      portrait_credit: null,
      portrait_pos_x: 50,
      portrait_pos_y: 20,
      tint_primary: '#0a2a59',
      tint_secondary: '#1c4478',
      source_url: null,
    },
    prayers: [],
    novena: null,
    isFavourite: false,
    completedDays: Array.from({ length: 9 }, () => false),
    commonPrayers: [],
  };
}

describe('QuoteCardModal & SaintDetailView share integration', () => {
  const originalShare = navigator.share;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: originalShare,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: originalClipboard,
    });
  });

  it('renders Share quote card button, opens QuoteCardModal with preview/download/copy, and closes via Escape & Close button', async () => {
    render(
      <SaintDetailView
        detail={createSaintDetailFixture('Be still and trust God in hidden labour.')}
        activeTab="story"
      />,
    );

    const quoteCardBtn = screen.getByRole('button', { name: 'Share quote card' });
    expect(quoteCardBtn).toBeInTheDocument();

    fireEvent.click(quoteCardBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const previewImg = screen.getByRole('img', { name: 'Quote card for Saint Joseph' });
    expect(previewImg).toHaveAttribute('src', '/api/og/saint/joseph?format=card');

    const downloadLink = screen.getByRole('link', { name: 'Download Quote Card' });
    expect(downloadLink).toHaveAttribute('href', '/api/og/saint/joseph?format=card');
    expect(downloadLink).toHaveAttribute('download', 'joseph-quote-card.png');

    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringMatching(/\/saints\/joseph$/),
      );
    });
    expect(screen.getByText('Link copied to clipboard')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Share Saint Joseph' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close quote card' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('invokes navigator.share from top-right share button when Web Share is supported', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: shareMock,
    });

    render(
      <SaintDetailView
        detail={createSaintDetailFixture('Be still and trust God in hidden labour.')}
        activeTab="story"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Share Saint Joseph' }));

    await waitFor(() => {
      expect(shareMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('hides Share quote card and QuoteCardModal completely when message_quote is null', async () => {
    render(<SaintDetailView detail={createSaintDetailFixture(null)} activeTab="story" />);

    expect(screen.queryByRole('button', { name: 'Share quote card' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Share Saint Joseph' }));

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
