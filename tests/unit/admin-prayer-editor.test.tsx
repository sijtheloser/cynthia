import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPrayersListClient } from '@/components/admin/AdminPrayersListClient';
import { PrayerForm } from '@/components/admin/PrayerForm';
import {
  DAILY_PRAYER_CATEGORIES,
  DAILY_PRAYER_CATEGORY_META,
  DRAFT_PRAYER_PLACEHOLDER,
  formatPrayerLinesForEditor,
  parsePrayerLinesInput,
  resolveUniquePrayerSlug,
  SaveDailyPrayerInputSchema,
  type AdminDailyPrayerListItem,
} from '@/lib/saints/prayer-schemas';

const mockRouterPush = vi.fn();
const mockRouterRefresh = vi.fn();
const mockRevalidatePath = vi.fn();
const mockRevalidateTag = vi.fn();
const mockRequireAdmin = vi.fn();

const mockSaveDailyPrayerAction = vi.fn();
const mockUnpublishDailyPrayerAction = vi.fn();
const mockReorderDailyPrayerAction = vi.fn();
const mockDeleteDailyPrayerAction = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockRouterPush,
    refresh: mockRouterRefresh,
  }),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}));

vi.mock('@/lib/auth/guards', () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock('@/app/admin/prayers/actions', () => ({
  saveDailyPrayerAction: (...args: unknown[]) => mockSaveDailyPrayerAction(...args),
  unpublishDailyPrayerAction: (...args: unknown[]) => mockUnpublishDailyPrayerAction(...args),
  reorderDailyPrayerAction: (...args: unknown[]) => mockReorderDailyPrayerAction(...args),
  deleteDailyPrayerAction: (...args: unknown[]) => mockDeleteDailyPrayerAction(...args),
}));

const PRAYER_ID_1 = '11111111-1111-4111-8111-111111111111';
const PRAYER_ID_2 = '22222222-2222-4222-8222-222222222222';
const PRAYER_ID_3 = '33333333-3333-4333-8333-333333333333';
const ADMIN_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function createBasePayload(overrides: Record<string, unknown> = {}) {
  return {
    slug: 'morning-offering',
    title: 'Morning Offering',
    category: 'morning' as const,
    kind: 'Traditional',
    note: 'A quiet prayer to begin the day.',
    sortOrder: 1,
    status: 'published' as const,
    text: ['O Jesus, through the Immaculate Heart of Mary, I offer you my prayers.'],
    ...overrides,
  };
}

describe('prayer-schemas helpers & validation', () => {
  it('supports all four daily prayer categories with clean labels and short labels', () => {
    expect(DAILY_PRAYER_CATEGORIES).toEqual(['morning', 'evening', 'devotion', 'common']);
    expect(DAILY_PRAYER_CATEGORY_META.morning.label).toBe('Morning Prayers');
    expect(DAILY_PRAYER_CATEGORY_META.morning.shortLabel).toBe('Morning');
    expect(DAILY_PRAYER_CATEGORY_META.evening.label).toBe('Evening Prayers');
    expect(DAILY_PRAYER_CATEGORY_META.evening.shortLabel).toBe('Evening');
    expect(DAILY_PRAYER_CATEGORY_META.devotion.label).toBe('Catholic Devotions');
    expect(DAILY_PRAYER_CATEGORY_META.devotion.shortLabel).toBe('Devotions');
    expect(DAILY_PRAYER_CATEGORY_META.common.label).toBe('Common Prayers');
    expect(DAILY_PRAYER_CATEGORY_META.common.shortLabel).toBe('Common');

    for (const category of DAILY_PRAYER_CATEGORIES) {
      const parsed = SaveDailyPrayerInputSchema.safeParse(createBasePayload({ category }));
      expect(parsed.success).toBe(true);
    }
  });

  it('allows empty text for drafts, requires >= 1 real line for publish, and normalizes optional note', () => {
    const emptyDraft = SaveDailyPrayerInputSchema.safeParse(
      createBasePayload({
        status: 'draft',
        text: [],
        note: '   ',
      }),
    );
    expect(emptyDraft.success).toBe(true);
    if (emptyDraft.success) {
      expect(emptyDraft.data.text).toEqual([]);
      expect(emptyDraft.data.note).toBeNull();
    }

    const placeholderDraft = SaveDailyPrayerInputSchema.safeParse(
      createBasePayload({
        status: 'draft',
        text: [DRAFT_PRAYER_PLACEHOLDER],
      }),
    );
    expect(placeholderDraft.success).toBe(true);
    if (placeholderDraft.success) {
      expect(placeholderDraft.data.text).toEqual([]);
    }

    const emptyPublish = SaveDailyPrayerInputSchema.safeParse(
      createBasePayload({
        status: 'published',
        text: ['   ', DRAFT_PRAYER_PLACEHOLDER],
      }),
    );
    expect(emptyPublish.success).toBe(false);

    const validPublish = SaveDailyPrayerInputSchema.safeParse(
      createBasePayload({
        status: 'published',
        text: ['  First verse  ', '', 'Second verse'],
      }),
    );
    expect(validPublish.success).toBe(true);
    if (validPublish.success) {
      expect(validPublish.data.text).toEqual(['First verse', 'Second verse']);
    }
  });

  it('generates diacritic-free unique slugs with -2/-3 collision suffixes and cleans editor lines', () => {
    expect(resolveUniquePrayerSlug('Saint Thérèse Prayer', [])).toBe('saint-therese-prayer');
    expect(resolveUniquePrayerSlug('---', [])).toBe('prayer');
    expect(
      resolveUniquePrayerSlug('The Angelus', ['The-Angelus', 'the-angelus-2']),
    ).toBe('the-angelus-3');

    expect(parsePrayerLinesInput('Line 1\r\n\r\n  Line 2  \n  ')).toEqual(['Line 1', 'Line 2']);
    expect(formatPrayerLinesForEditor([DRAFT_PRAYER_PLACEHOLDER])).toBe('');
    expect(formatPrayerLinesForEditor(['Line 1', '  Line 2 '])).toBe('Line 1\nLine 2');
  });
});

describe('admin daily prayer server actions', () => {
  beforeEach(() => {
    mockRevalidatePath.mockReset();
    mockRevalidateTag.mockReset();
    mockRequireAdmin.mockReset();
  });

  it('saveDailyPrayerAction persists draft placeholder, locks slug after publish, and preserves published_at', async () => {
    const actualActions = await vi.importActual<typeof import('@/app/admin/prayers/actions')>(
      '@/app/admin/prayers/actions',
    );

    const insertedPayloads: Record<string, unknown>[] = [];
    const insertBuilder = {
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: { id: PRAYER_ID_1, slug: 'morning-offering-2' },
          error: null,
        }),
      }),
    };
    const fromMockCreate = vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({
        data: [{ id: PRAYER_ID_2, slug: 'morning-offering' }],
        error: null,
      }),
      insert: vi.fn((payload: Record<string, unknown>) => {
        insertedPayloads.push(payload);
        return insertBuilder;
      }),
    });

    mockRequireAdmin.mockResolvedValueOnce({
      user: { id: ADMIN_USER_ID },
      supabase: { from: fromMockCreate },
    });

    const draftResult = await actualActions.saveDailyPrayerAction({
      slug: 'morning-offering',
      title: 'Morning Offering',
      category: 'morning',
      kind: 'Traditional',
      note: null,
      sortOrder: 1,
      status: 'draft',
      text: [],
    });

    expect(draftResult).toEqual({
      ok: true,
      id: PRAYER_ID_1,
      slug: 'morning-offering-2',
      status: 'draft',
    });
    expect(insertedPayloads[0]).toMatchObject({
      slug: 'morning-offering-2',
      text: [DRAFT_PRAYER_PLACEHOLDER],
      status: 'draft',
      published_at: null,
      created_by: ADMIN_USER_ID,
      updated_by: ADMIN_USER_ID,
    });
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:prayers');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:daily-prayer:morning-offering-2');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/prayers');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/prayers/morning-offering-2');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/prayers');
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/admin/prayers/${PRAYER_ID_1}`);

    // Now update an already-published prayer: slug must stay locked & published_at preserved
    mockRevalidatePath.mockReset();
    mockRevalidateTag.mockReset();
    const originalPublishedAt = '2026-01-15T10:30:00.000Z';
    const updatedPayloads: Record<string, unknown>[] = [];

    const lookupChain = {
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: PRAYER_ID_1,
            slug: 'locked-angelus',
            status: 'published',
            published_at: originalPublishedAt,
          },
          error: null,
        }),
      }),
    };
    const updateChain = {
      eq: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { id: PRAYER_ID_1, slug: 'locked-angelus' },
            error: null,
          }),
        }),
      }),
    };
    const fromMockUpdate = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue(lookupChain),
      update: vi.fn((payload: Record<string, unknown>) => {
        updatedPayloads.push(payload);
        return updateChain;
      }),
    });

    mockRequireAdmin.mockResolvedValueOnce({
      user: { id: ADMIN_USER_ID },
      supabase: { from: fromMockUpdate },
    });

    const updateResult = await actualActions.saveDailyPrayerAction({
      id: PRAYER_ID_1,
      slug: 'tampered-new-slug',
      title: 'The Angelus (Edited)',
      category: 'devotion',
      kind: 'Traditional Marian Devotion',
      note: 'Updated note',
      sortOrder: 2,
      status: 'published',
      text: ['The Angel of the Lord declared unto Mary.'],
    });

    expect(updateResult).toEqual({
      ok: true,
      id: PRAYER_ID_1,
      slug: 'locked-angelus',
      status: 'published',
    });
    expect(updatedPayloads[0]).toMatchObject({
      slug: 'locked-angelus',
      published_at: originalPublishedAt,
      updated_by: ADMIN_USER_ID,
    });
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:prayers');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:daily-prayer:locked-angelus');
  });

  it('unpublishDailyPrayerAction keeps published_at intact and sets status to draft', async () => {
    const actualActions = await vi.importActual<typeof import('@/app/admin/prayers/actions')>(
      '@/app/admin/prayers/actions',
    );

    const updatePayloads: Record<string, unknown>[] = [];
    const fromMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: PRAYER_ID_1,
              slug: 'the-angelus',
              published_at: '2026-02-01T00:00:00.000Z',
            },
            error: null,
          }),
        }),
      }),
      update: vi.fn((payload: Record<string, unknown>) => {
        updatePayloads.push(payload);
        return {
          eq: vi.fn().mockResolvedValue({ error: null }),
        };
      }),
    });

    mockRequireAdmin.mockResolvedValueOnce({
      user: { id: ADMIN_USER_ID },
      supabase: { from: fromMock },
    });

    const result = await actualActions.unpublishDailyPrayerAction({ id: PRAYER_ID_1 });
    expect(result).toEqual({ ok: true, id: PRAYER_ID_1, slug: 'the-angelus' });
    expect(updatePayloads[0]).toEqual({ status: 'draft', updated_by: ADMIN_USER_ID });
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:prayers');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:daily-prayer:the-angelus');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/prayers/the-angelus');
  });

  it('reorderDailyPrayerAction breaks tied sort_order=0 cleanly and assigns sequential sort_orders', async () => {
    const actualActions = await vi.importActual<typeof import('@/app/admin/prayers/actions')>(
      '@/app/admin/prayers/actions',
    );

    const updates: Array<{ id: string; sort_order: number }> = [];
    const selectMock = vi.fn().mockImplementation((cols: string) => {
      if (cols.includes('category')) {
        return {
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: PRAYER_ID_2, category: 'morning', sort_order: 0 },
              error: null,
            }),
          }),
        };
      }
      return {
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  { id: PRAYER_ID_1, sort_order: 0, title: 'Alpha Prayer' },
                  { id: PRAYER_ID_2, sort_order: 0, title: 'Beta Prayer' },
                  { id: PRAYER_ID_3, sort_order: 0, title: 'Gamma Prayer' },
                ],
                error: null,
              }),
            }),
          }),
        }),
      };
    });

    const updateMock = vi.fn((payload: { sort_order: number }) => ({
      eq: vi.fn((_col: string, rowId: string) => {
        updates.push({ id: rowId, sort_order: payload.sort_order });
        return Promise.resolve({ error: null });
      }),
    }));

    mockRequireAdmin.mockResolvedValueOnce({
      user: { id: ADMIN_USER_ID },
      supabase: {
        from: vi.fn().mockReturnValue({
          select: selectMock,
          update: updateMock,
        }),
      },
    });

    const result = await actualActions.reorderDailyPrayerAction({
      id: PRAYER_ID_2,
      direction: 'up',
    });

    expect(result).toEqual({ ok: true });
    // After moving PRAYER_ID_2 up: order becomes [PRAYER_ID_2 (0), PRAYER_ID_1 (10), PRAYER_ID_3 (20)]
    expect(updates).toEqual([
      { id: PRAYER_ID_1, sort_order: 10 },
      { id: PRAYER_ID_3, sort_order: 20 },
    ]);
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:prayers');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/prayers');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/prayers');
  });

  it('deleteDailyPrayerAction deletes the row and revalidates dependent routes', async () => {
    const actualActions = await vi.importActual<typeof import('@/app/admin/prayers/actions')>(
      '@/app/admin/prayers/actions',
    );

    const eqDeleteMock = vi.fn().mockResolvedValue({ error: null });
    mockRequireAdmin.mockResolvedValueOnce({
      user: { id: ADMIN_USER_ID },
      supabase: {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: PRAYER_ID_1, slug: 'morning-offering' },
                error: null,
              }),
            }),
          }),
          delete: vi.fn().mockReturnValue({
            eq: eqDeleteMock,
          }),
        }),
      },
    });

    const result = await actualActions.deleteDailyPrayerAction({ id: PRAYER_ID_1 });
    expect(result).toEqual({ ok: true, id: PRAYER_ID_1 });
    expect(eqDeleteMock).toHaveBeenCalledWith('id', PRAYER_ID_1);
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:prayers');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:daily-prayer:morning-offering');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/prayers/morning-offering');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/prayers');
  });
});

describe('PrayerForm & AdminPrayersListClient UI', () => {
  beforeEach(() => {
    mockRouterPush.mockReset();
    mockRouterRefresh.mockReset();
    mockSaveDailyPrayerAction.mockReset();
    mockUnpublishDailyPrayerAction.mockReset();
    mockReorderDailyPrayerAction.mockReset();
    mockDeleteDailyPrayerAction.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('toggles Edit | Live Preview, updates live preview, scales --reader-scale on A-/A+, and enforces strict .rubric', () => {
    render(<PrayerForm mode="create" />);

    const editBtn = screen.getByRole('button', { name: 'Edit' });
    const previewToggleBtn = screen.getByRole('button', { name: 'Live Preview' });
    expect(editBtn).toHaveAttribute('aria-pressed', 'true');
    expect(previewToggleBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(previewToggleBtn);
    expect(previewToggleBtn).toHaveAttribute('aria-pressed', 'true');
    expect(editBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(editBtn);

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'The Angelus' },
    });
    expect(screen.getByLabelText('URL Slug')).toHaveValue('the-angelus');

    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'devotion' },
    });
    fireEvent.change(screen.getByLabelText('Kind / Attribution'), {
      target: { value: 'Traditional Marian Devotion' },
    });
    fireEvent.change(screen.getByLabelText('Note (Optional)'), {
      target: { value: 'Prayed morning, noon, and evening.' },
    });
    fireEvent.change(screen.getByLabelText('Prayer Text'), {
      target: {
        value:
          '(Kneel)\nPray for us, O holy Mother of God.\n(Let us pray.)\nPour forth, we beseech thee, O Lord.',
      },
    });

    const previewFrame = screen.getByTestId('prayer-live-preview');
    expect(within(previewFrame).getByText('Catholic Devotion')).toBeInTheDocument();
    expect(within(previewFrame).getByText('The Angelus')).toBeInTheDocument();
    expect(within(previewFrame).getByText('Traditional Marian Devotion')).toBeInTheDocument();
    expect(within(previewFrame).getByText('Prayed morning, noon, and evening.')).toBeInTheDocument();

    const kneelLine = within(previewFrame).getByText('(Kneel)');
    const letUsPrayLine = within(previewFrame).getByText('(Let us pray.)');
    const prayForUsLine = within(previewFrame).getByText('Pray for us, O holy Mother of God.');
    const bodyLine = within(previewFrame).getByText('Pour forth, we beseech thee, O Lord.');

    expect(kneelLine).toHaveClass('rubric');
    expect(letUsPrayLine).toHaveClass('rubric');
    expect(prayForUsLine).not.toHaveClass('rubric');
    expect(bodyLine).not.toHaveClass('rubric');

    // Scale A- / A+
    expect(previewFrame.style.getPropertyValue('--reader-scale')).toBe('1');
    fireEvent.click(within(previewFrame).getByRole('button', { name: /A\+/i }));
    expect(previewFrame.style.getPropertyValue('--reader-scale')).toBe('1.15');
    fireEvent.click(within(previewFrame).getByRole('button', { name: /A-/i }));
    expect(previewFrame.style.getPropertyValue('--reader-scale')).toBe('1');
    fireEvent.click(within(previewFrame).getByRole('button', { name: /A-/i }));
    expect(previewFrame.style.getPropertyValue('--reader-scale')).toBe('0.9');
  });

  it('hides draft placeholder text on reopen, locks slug when publishedAt is set, and runs save/unpublish/delete actions', async () => {
    mockSaveDailyPrayerAction.mockResolvedValue({
      ok: true,
      id: PRAYER_ID_1,
      slug: 'morning-offering',
      status: 'draft',
    });

    const { rerender } = render(
      <PrayerForm
        mode="edit"
        initialPrayer={{
          id: PRAYER_ID_1,
          slug: 'morning-offering',
          title: 'Morning Offering',
          category: 'morning',
          kind: 'Traditional',
          note: null,
          text: [DRAFT_PRAYER_PLACEHOLDER],
          sort_order: 1,
          status: 'draft',
          published_at: null,
        }}
      />,
    );

    const textArea = screen.getByLabelText('Prayer Text') as HTMLTextAreaElement;
    expect(textArea.value).toBe('');
    expect(screen.getByLabelText('URL Slug')).not.toHaveAttribute('readonly');

    // Attempt to publish empty prayer -> blocks client-side with validation alert
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least one line/i);
    expect(mockSaveDailyPrayerAction).not.toHaveBeenCalled();

    // Save Draft succeeds
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }));
    await waitFor(() => {
      expect(mockSaveDailyPrayerAction).toHaveBeenCalledWith({
        id: PRAYER_ID_1,
        slug: 'morning-offering',
        title: 'Morning Offering',
        category: 'morning',
        kind: 'Traditional',
        note: null,
        sortOrder: 1,
        status: 'draft',
        text: [],
      });
    });

    // Re-render as a previously published prayer (slug locked!)
    mockUnpublishDailyPrayerAction.mockResolvedValueOnce({
      ok: true,
      id: PRAYER_ID_1,
      slug: 'morning-offering',
    });
    mockDeleteDailyPrayerAction.mockResolvedValueOnce({
      ok: true,
      id: PRAYER_ID_1,
    });

    rerender(
      <PrayerForm
        key="published-prayer"
        mode="edit"
        initialPrayer={{
          id: PRAYER_ID_1,
          slug: 'morning-offering',
          title: 'Morning Offering',
          category: 'morning',
          kind: 'Traditional',
          note: null,
          text: ['O Jesus, through the Immaculate Heart of Mary...'],
          sort_order: 1,
          status: 'published',
          published_at: '2026-02-01T00:00:00.000Z',
        }}
      />,
    );

    const lockedSlugInput = screen.getByLabelText('URL Slug');
    expect(lockedSlugInput).toHaveAttribute('readonly');
    expect(screen.getByText(/Slug locked after first publish/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => {
      expect(mockUnpublishDailyPrayerAction).toHaveBeenCalledWith({ id: PRAYER_ID_1 });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Delete this prayer permanently?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    await waitFor(() => {
      expect(mockDeleteDailyPrayerAction).toHaveBeenCalledWith({ id: PRAYER_ID_1 });
    });
    expect(mockRouterPush).toHaveBeenCalledWith('/admin/prayers');
  });

  it('AdminPrayersListClient filters by category, searches, and calls reorderDailyPrayerAction', async () => {
    mockReorderDailyPrayerAction.mockResolvedValue({ ok: true });

    const prayers: AdminDailyPrayerListItem[] = [
      {
        id: PRAYER_ID_1,
        slug: 'morning-offering',
        title: 'Morning Offering',
        category: 'morning',
        kind: 'Traditional',
        note: 'Begin the day with Christ',
        sort_order: 0,
        status: 'published',
        published_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-02T00:00:00.000Z',
      },
      {
        id: PRAYER_ID_2,
        slug: 'guardian-angel',
        title: 'Guardian Angel Prayer',
        category: 'morning',
        kind: 'Traditional',
        note: null,
        sort_order: 10,
        status: 'draft',
        published_at: null,
        updated_at: '2026-01-03T00:00:00.000Z',
      },
      {
        id: PRAYER_ID_3,
        slug: 'the-angelus',
        title: 'The Angelus',
        category: 'devotion',
        kind: 'Marian Devotion',
        note: null,
        sort_order: 0,
        status: 'published',
        published_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-02T00:00:00.000Z',
      },
    ];

    render(<AdminPrayersListClient prayers={prayers} />);

    // Filter to Morning Prayers
    fireEvent.click(screen.getByRole('tab', { name: /Morning Prayers/i }));
    expect(screen.getByText('Morning Offering')).toBeInTheDocument();
    expect(screen.getByText('Guardian Angel Prayer')).toBeInTheDocument();
    expect(screen.queryByText('The Angelus')).not.toBeInTheDocument();

    const moveUpFirst = screen.getByRole('button', { name: 'Move up: Morning Offering' });
    const moveDownFirst = screen.getByRole('button', { name: 'Move down: Morning Offering' });
    const moveUpSecond = screen.getByRole('button', { name: 'Move up: Guardian Angel Prayer' });
    const moveDownSecond = screen.getByRole('button', { name: 'Move down: Guardian Angel Prayer' });

    expect(moveUpFirst).toBeDisabled();
    expect(moveDownFirst).not.toBeDisabled();
    expect(moveUpSecond).not.toBeDisabled();
    expect(moveDownSecond).toBeDisabled();

    fireEvent.click(moveUpSecond);
    await waitFor(() => {
      expect(mockReorderDailyPrayerAction).toHaveBeenCalledWith({
        id: PRAYER_ID_2,
        direction: 'up',
      });
    });
    expect(mockRouterRefresh).toHaveBeenCalledTimes(1);

    // Search filters results
    fireEvent.click(screen.getByRole('tab', { name: /^All/i }));
    fireEvent.change(screen.getByLabelText('Search daily prayers'), {
      target: { value: 'angelus' },
    });
    expect(screen.getByText('The Angelus')).toBeInTheDocument();
    expect(screen.queryByText('Morning Offering')).not.toBeInTheDocument();
  });
});
