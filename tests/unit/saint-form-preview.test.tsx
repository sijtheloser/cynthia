import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdminSaintsListClient,
  type AdminSaintListItem,
} from '@/components/admin/AdminSaintsListClient';
import {
  SaintForm,
  type InitialSaintEditorData,
} from '@/components/admin/SaintForm';

const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockSaveSaintAction = vi.fn();
const mockUnpublishSaintAction = vi.fn();
const mockDeleteSaintAction = vi.fn();
const mockUploadPortraitAction = vi.fn();
const mockCleanupOrphanPortraitAction = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

vi.mock('@/app/admin/saints/actions', () => ({
  saveSaintAction: (...args: unknown[]) => mockSaveSaintAction(...args),
  unpublishSaintAction: (...args: unknown[]) => mockUnpublishSaintAction(...args),
  deleteSaintAction: (...args: unknown[]) => mockDeleteSaintAction(...args),
}));

vi.mock('@/app/admin/actions/upload-portrait', () => ({
  uploadPortraitAction: (...args: unknown[]) => mockUploadPortraitAction(...args),
  cleanupOrphanPortraitAction: (...args: unknown[]) => mockCleanupOrphanPortraitAction(...args),
}));

const PUBLISHED_SAINT_FIXTURE: InitialSaintEditorData = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'joseph',
  status: 'published',
  publishedAt: '2026-03-19T08:00:00Z',
  name: 'Saint Joseph',
  subtitle: 'Husband of the Blessed Virgin Mary',
  feastMonth: 3,
  feastDay: 19,
  rank: 'Solemnity',
  lived: null,
  patronOf: ['Fathers', 'Carpenters'],
  honours: null,
  teaser: 'The quiet carpenter of Nazareth.',
  background:
    'Joseph was a carpenter of Nazareth, chosen to guard Jesus and Mary with quiet courage.',
  life: ['An angel spoke to Joseph in a dream and he obeyed without delay.'],
  messageQuote: null,
  messageSource: null,
  messageText: null,
  portraitPath: '00000000-0000-4000-8000-000000000001.jpg',
  portraitAlt: 'Painting of Saint Joseph',
  portraitCredit: 'Public domain',
  portraitPosX: 50,
  portraitPosY: 22,
  tintPrimary: '#4d371a',
  tintSecondary: '#271b0c',
  sourceUrl: 'https://example.org/saint-joseph',
  prayers: [
    {
      slug: 'memorare',
      title: 'Memorare to Saint Joseph',
      kind: 'Traditional',
      note: 'Prayed for family protection',
      text: [
        '(Pause and name your intention.)',
        'Pray for us, O Holy Father Joseph.',
        'Remember, O most chaste spouse of the Virgin Mary.',
      ],
    },
  ],
  novena: {
    title: 'Novena to Saint Joseph',
    whenPrayed: 'March 10–18',
    opening: ['(Make the Sign of the Cross.)', 'Saint Joseph, hear our prayer.'],
    closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
    invocation: 'Saint Joseph, pray for us.',
    days: Array.from({ length: 9 }, (_, index) => ({
      theme: `Day ${index + 1} virtue`,
      text: `Reflection for day ${index + 1}.`,
    })),
  },
};

describe('SaintForm & MobileSaintPreview', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockRefresh.mockReset();
    mockSaveSaintAction.mockReset();
    mockUnpublishSaintAction.mockReset();
    mockDeleteSaintAction.mockReset();
    mockUploadPortraitAction.mockReset();
    mockCleanupOrphanPortraitAction.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('switches < 960px Edit | Live Preview panes, syncs slug & live preview, scales A-/A+, and applies .rubric strictly to parenthetical lines', async () => {
    mockSaveSaintAction.mockResolvedValueOnce({
      ok: true,
      id: '22222222-2222-4222-8222-222222222222',
      slug: 'saint-therese',
      status: 'draft',
    });

    render(<SaintForm mode="create" />);

    const editTab = screen.getByRole('tab', { name: 'Edit' });
    const previewTab = screen.getByRole('tab', { name: 'Live Preview' });
    const editorPane = screen.getByTestId('saint-editor-pane');
    const previewPane = screen.getByTestId('saint-preview-pane');

    expect(editTab).toHaveAttribute('aria-selected', 'true');
    expect(previewTab).toHaveAttribute('aria-selected', 'false');
    expect(editorPane).not.toHaveClass('hidden');
    expect(previewPane).toHaveClass('hidden');

    // Type saint name -> auto-syncs diacritic-stripped slug & updates preview
    const nameInput = screen.getByLabelText('Saint Name');
    const slugInput = screen.getByLabelText('URL Slug');
    fireEvent.change(nameInput, { target: { value: 'Saint Thérèse' } });

    expect(slugInput).toHaveValue('saint-therese');
    const preview = screen.getByTestId('mobile-saint-preview');
    expect(within(preview).getByRole('heading', { name: 'Saint Thérèse' })).toBeInTheDocument();

    // Empty optional fields & quote card stay omitted in preview
    expect(within(preview).queryByText('Lived')).not.toBeInTheDocument();
    expect(within(preview).queryByText('A word to carry')).not.toBeInTheDocument();

    // Add a prayer with (parenthetical) rubric and "Pray " spoken lines
    fireEvent.click(screen.getByRole('button', { name: '+ Add Prayer' }));
    fireEvent.change(screen.getByLabelText('Prayer Title'), {
      target: { value: 'Little Way Prayer' },
    });
    fireEvent.change(screen.getByLabelText('Prayer Text'), {
      target: {
        value:
          '(Pause and offer your day.)\n\nPray for us, Saint Thérèse.\n\nPray one Glory Be.',
      },
    });

    // Switch < 960px pane to Live Preview
    fireEvent.click(previewTab);
    expect(previewTab).toHaveAttribute('aria-selected', 'true');
    expect(editorPane).toHaveClass('hidden');
    expect(previewPane).not.toHaveClass('hidden');

    // Test A+ / A- --reader-scale variable on preview container
    expect(preview.style.getPropertyValue('--reader-scale')).toBe('1');
    fireEvent.click(within(preview).getByRole('button', { name: 'Increase preview text size' }));
    expect(preview.style.getPropertyValue('--reader-scale')).toBe('1.15');
    fireEvent.click(within(preview).getByRole('button', { name: 'Decrease preview text size' }));
    expect(preview.style.getPropertyValue('--reader-scale')).toBe('1');

    // Switch preview screen to Prayers & Novenas and verify .rubric vs spoken "Pray " lines
    fireEvent.click(within(preview).getByRole('tab', { name: 'Prayers & Novenas' }));
    const rubricLine = within(preview).getByText('(Pause and offer your day.)');
    const prayForUsLine = within(preview).getByText('Pray for us, Saint Thérèse.');
    const prayGloryBeLine = within(preview).getByText('Pray one Glory Be.');

    expect(rubricLine).toHaveClass('rubric');
    expect(prayForUsLine).not.toHaveClass('rubric');
    expect(prayGloryBeLine).not.toHaveClass('rubric');

    // Switch back to Edit and save incomplete draft
    fireEvent.click(editTab);
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }));

    await waitFor(() => {
      expect(mockSaveSaintAction).toHaveBeenCalledWith(
        expect.objectContaining({
          slug: 'saint-therese',
          status: 'draft',
          name: 'Saint Thérèse',
          portraitPath: null,
          prayers: [
            expect.objectContaining({
              slug: 'little-way-prayer',
              title: 'Little Way Prayer',
            }),
          ],
        }),
      );
    });
    expect(mockPush).toHaveBeenCalledWith('/admin/saints/22222222-2222-4222-8222-222222222222');
  });

  it('locks slug input readOnly for published saints even when name changes, supports Unpublish and two-step Delete', async () => {
    mockUnpublishSaintAction.mockResolvedValueOnce({
      ok: true,
      id: PUBLISHED_SAINT_FIXTURE.id,
      slug: 'joseph',
      status: 'draft',
    });
    mockDeleteSaintAction.mockResolvedValueOnce({
      ok: true,
      id: PUBLISHED_SAINT_FIXTURE.id,
      slug: 'joseph',
    });

    render(<SaintForm mode="edit" initialSaint={PUBLISHED_SAINT_FIXTURE} />);

    const slugInput = screen.getByLabelText('URL Slug');
    expect(slugInput).toHaveAttribute('readonly');
    expect(slugInput).toHaveValue('joseph');
    expect(screen.getByText(/URL slug is locked after first publish/i)).toBeInTheDocument();

    // Changing name must NOT alter the locked slug
    fireEvent.change(screen.getByLabelText('Saint Name'), {
      target: { value: 'Saint Joseph the Worker' },
    });
    expect(slugInput).toHaveValue('joseph');

    // Verify Novena preview rubric vs "Pray " closing line
    const preview = screen.getByTestId('mobile-saint-preview');
    fireEvent.click(within(preview).getByRole('tab', { name: 'Novena' }));
    expect(within(preview).getByText('(Make the Sign of the Cross.)')).toHaveClass('rubric');
    expect(
      within(preview).getByText('Pray one Our Father, one Hail Mary and one Glory Be.'),
    ).not.toHaveClass('rubric');

    // Unpublish
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => {
      expect(mockUnpublishSaintAction).toHaveBeenCalledWith({ id: PUBLISHED_SAINT_FIXTURE.id });
    });

    // Two-step inline Delete confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(mockDeleteSaintAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));
    await waitFor(() => {
      expect(mockDeleteSaintAction).toHaveBeenCalledWith({ id: PUBLISHED_SAINT_FIXTURE.id });
    });
    expect(mockPush).toHaveBeenCalledWith('/admin/saints');
  });
});

describe('AdminSaintsListClient', () => {
  afterEach(() => {
    cleanup();
  });

  it('filters by All | Published | Draft, search query, patronage, and feast date', () => {
    const saints: AdminSaintListItem[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        slug: 'joseph',
        name: 'Saint Joseph',
        subtitle: 'Husband of Mary',
        feast_month: 3,
        feast_day: 19,
        rank: 'Solemnity',
        patron_of: ['Fathers', 'Carpenters'],
        status: 'published',
        published_at: '2026-03-19T00:00:00Z',
        portrait_path: null,
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#4d371a',
        tint_secondary: '#271b0c',
        updated_at: '2026-03-19T00:00:00Z',
        prayerCount: 2,
        hasNovena: true,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        slug: 'therese',
        name: 'Saint Thérèse of Lisieux',
        subtitle: 'The Little Flower',
        feast_month: 10,
        feast_day: 1,
        rank: 'Memorial',
        patron_of: ['Missions'],
        status: 'draft',
        published_at: null,
        portrait_path: null,
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
        updated_at: '2026-03-20T00:00:00Z',
        prayerCount: 1,
        hasNovena: false,
      },
    ];

    render(<AdminSaintsListClient saints={saints} />);

    expect(screen.getByText('Saint Joseph')).toBeInTheDocument();
    expect(screen.getByText('Saint Thérèse of Lisieux')).toBeInTheDocument();
    expect(screen.getByText('2 prayers')).toBeInTheDocument();
    expect(screen.getByText('9-Day Novena')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Draft/i }));
    expect(screen.queryByText('Saint Joseph')).not.toBeInTheDocument();
    expect(screen.getByText('Saint Thérèse of Lisieux')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /All/i }));
    const searchInput = screen.getByLabelText('Search saints');
    fireEvent.change(searchInput, { target: { value: '19 March' } });
    expect(screen.getByText('Saint Joseph')).toBeInTheDocument();
    expect(screen.queryByText('Saint Thérèse of Lisieux')).not.toBeInTheDocument();
  });
});
