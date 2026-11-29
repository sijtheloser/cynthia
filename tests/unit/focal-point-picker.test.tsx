import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FocalPointPicker } from '@/components/admin/FocalPointPicker';
import { buildAdminOverviewData, type AdminOverviewDailyPrayer, type AdminOverviewSaint } from '@/lib/saints/admin-queries';

const mockUploadPortraitAction = vi.fn();
const mockCleanupOrphanPortraitAction = vi.fn();

vi.mock('@/app/admin/actions/upload-portrait', () => ({
  uploadPortraitAction: (...args: unknown[]) => mockUploadPortraitAction(...args),
  cleanupOrphanPortraitAction: (...args: unknown[]) => mockCleanupOrphanPortraitAction(...args),
}));

describe('FocalPointPicker', () => {
  beforeEach(() => {
    mockUploadPortraitAction.mockReset();
    mockCleanupOrphanPortraitAction.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('sets focal point from click coordinates without typing, nudges with arrows, and resets to 50/20', () => {
    const onFocalPointChange = vi.fn();

    render(
      <FocalPointPicker
        name="Saint Joseph"
        portraitPath={null}
        posX={50}
        posY={20}
        tintPrimary="#0a2a59"
        tintSecondary="#1c4478"
        onFocalPointChange={onFocalPointChange}
      />,
    );

    const stage = screen.getByRole('application', { name: /Portrait focal point picker/i });
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 20,
      top: 40,
      width: 200,
      height: 250,
      right: 220,
      bottom: 290,
      x: 20,
      y: 40,
      toJSON: () => ({}),
    });

    fireEvent.click(stage, { clientX: 90, clientY: 140 });
    expect(onFocalPointChange).toHaveBeenCalledWith({ posX: 35, posY: 40 });

    fireEvent.keyDown(stage, { key: 'ArrowRight' });
    expect(onFocalPointChange).toHaveBeenCalledWith({ posX: 55, posY: 20 });

    fireEvent.keyDown(stage, { key: 'ArrowDown', shiftKey: true });
    expect(onFocalPointChange).toHaveBeenCalledWith({ posX: 50, posY: 21 });

    fireEvent.click(screen.getByRole('button', { name: 'Reset focal point' }));
    expect(onFocalPointChange).toHaveBeenLastCalledWith({ posX: 50, posY: 20 });
  });

  it('uploads a portrait, cleans up unsaved upload on Remove photo, and invokes callbacks', async () => {
    const uploadedUuid = '33333333-3333-4333-8333-333333333333.jpg';
    mockUploadPortraitAction.mockResolvedValueOnce({
      ok: true,
      portraitPath: uploadedUuid,
      portraitUrl: `https://example.supabase.co/storage/v1/object/public/saint-portraits/${uploadedUuid}`,
      width: 800,
      height: 1000,
      tintPrimary: '#122c52',
      tintSecondary: '#0c1e3a',
    });
    mockCleanupOrphanPortraitAction.mockResolvedValueOnce({ ok: true, deleted: true });

    const onFocalPointChange = vi.fn();
    const onPortraitUploaded = vi.fn();
    const onPortraitRemoved = vi.fn();

    const { container, rerender } = render(
      <FocalPointPicker
        name="Saint Thérèse"
        portraitPath={null}
        posX={50}
        posY={20}
        tintPrimary="#0a2a59"
        tintSecondary="#1c4478"
        onFocalPointChange={onFocalPointChange}
        onPortraitUploaded={onPortraitUploaded}
        onPortraitRemoved={onPortraitRemoved}
      />,
    );

    const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'therese.png', {
      type: 'image/png',
    });

    fireEvent.change(fileInput!, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockUploadPortraitAction).toHaveBeenCalledTimes(1);
    });
    expect(onPortraitUploaded).toHaveBeenCalledWith({
      portraitPath: uploadedUuid,
      tintPrimary: '#122c52',
      tintSecondary: '#0c1e3a',
    });

    rerender(
      <FocalPointPicker
        name="Saint Thérèse"
        portraitPath={uploadedUuid}
        posX={50}
        posY={20}
        tintPrimary="#122c52"
        tintSecondary="#0c1e3a"
        onFocalPointChange={onFocalPointChange}
        onPortraitUploaded={onPortraitUploaded}
        onPortraitRemoved={onPortraitRemoved}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));

    await waitFor(() => {
      expect(mockCleanupOrphanPortraitAction).toHaveBeenCalledWith({
        portraitPath: uploadedUuid,
      });
    });
    expect(onPortraitRemoved).toHaveBeenCalledTimes(1);
  });
});

describe('buildAdminOverviewData', () => {
  it('accurately counts published vs draft saints and prayers and picks Today strictly from published saints', () => {
    const saints: AdminOverviewSaint[] = [
      {
        id: 'draft-feast',
        slug: 'draft-feast',
        name: 'Draft Saint',
        subtitle: null,
        feast_month: 3,
        feast_day: 19,
        rank: null,
        teaser: null,
        background: 'Draft story.',
        portrait_path: null,
        portrait_alt: '',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
        status: 'draft',
        updated_at: '2026-03-20T10:00:00Z',
      },
      {
        id: 'pub-joseph',
        slug: 'joseph',
        name: 'Saint Joseph',
        subtitle: 'Husband of Mary',
        feast_month: 3,
        feast_day: 19,
        rank: 'Solemnity',
        teaser: 'Quiet carpenter of Nazareth.',
        background: 'Joseph was a carpenter.',
        portrait_path: '00000000-0000-4000-8000-000000000001.jpg',
        portrait_alt: 'Saint Joseph',
        portrait_pos_x: 50,
        portrait_pos_y: 22,
        tint_primary: '#4d371a',
        tint_secondary: '#271b0c',
        status: 'published',
        updated_at: '2026-03-18T08:00:00Z',
      },
      {
        id: 'pub-francis',
        slug: 'francis',
        name: 'Saint Francis of Assisi',
        subtitle: null,
        feast_month: 10,
        feast_day: 4,
        rank: 'Memorial',
        teaser: null,
        background: 'Francis rebuilt the Church.',
        portrait_path: '00000000-0000-4000-8000-000000000005.jpg',
        portrait_alt: 'Saint Francis',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#2c3d2d',
        tint_secondary: '#172118',
        status: 'published',
        updated_at: '2026-03-19T12:00:00Z',
      },
    ];

    const prayers: AdminOverviewDailyPrayer[] = [
      {
        id: 'p1',
        slug: 'morning-offering',
        title: 'Traditional Morning Offering',
        category: 'morning',
        status: 'published',
        updated_at: '2026-03-15T08:00:00Z',
      },
      {
        id: 'p2',
        slug: 'draft-devotion',
        title: 'Draft Devotion',
        category: 'devotion',
        status: 'draft',
        updated_at: '2026-03-21T09:00:00Z',
      },
      {
        id: 'p3',
        slug: 'angelus',
        title: 'The Angelus',
        category: 'devotion',
        status: 'published',
        updated_at: '2026-03-14T08:00:00Z',
      },
    ];

    const feastOverview = buildAdminOverviewData(saints, prayers, {
      year: 2026,
      month: 3,
      day: 19,
    });

    expect(feastOverview.publishedSaintsCount).toBe(2);
    expect(feastOverview.draftSaintsCount).toBe(1);
    expect(feastOverview.publishedPrayersCount).toBe(2);
    expect(feastOverview.draftPrayersCount).toBe(1);
    expect(feastOverview.todaySaint?.id).toBe('pub-joseph');
    expect(feastOverview.todayIsFeast).toBe(true);
    expect(feastOverview.recentSaints.map((s) => s.id)).toEqual([
      'draft-feast',
      'pub-francis',
      'pub-joseph',
    ]);
    expect(feastOverview.recentPrayers.map((p) => p.id)).toEqual(['p2', 'p1', 'p3']);

    // When only draft matches March 19, published rotation ignores the draft
    const onlyDraftFeast = buildAdminOverviewData(
      [saints[0], saints[2]],
      prayers,
      { year: 2026, month: 3, day: 19 },
    );
    expect(onlyDraftFeast.todaySaint?.id).toBe('pub-francis');
    expect(onlyDraftFeast.todayIsFeast).toBe(false);
  });
});
