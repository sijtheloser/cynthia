// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deduplicatePrayerSlugs,
  DEFAULT_NOVENA_CLOSING,
  resolveUniqueSlug,
  SaintDraftSchema,
  SaintNovenaInputSchema,
  SaintPublishSchema,
  SaveSaintInputSchema,
} from '@/lib/saints/schemas';
import {
  resolveUniqueStandaloneNovenaSlug,
  SaveStandaloneNovenaInputSchema,
  StandaloneNovenaDraftSchema,
  StandaloneNovenaPublishSchema,
} from '@/lib/saints/standalone-novena-schemas';

const mockRevalidatePath = vi.fn();
const mockRevalidateTag = vi.fn();
const mockRequireAdmin = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}));

vi.mock('@/lib/auth/guards', () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

import {
  deleteSaintAction,
  saveSaintAction,
  unpublishSaintAction,
} from '@/app/admin/saints/actions';

const VALID_SAINT_ID = '11111111-1111-4111-8111-111111111111';
const VALID_PORTRAIT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
const VALID_PORTRAIT_A_THUMB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-thumb.jpg';
const VALID_PORTRAIT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg';

function createValidNovenaFixture() {
  return {
    title: 'Novena to Saint Joseph',
    whenPrayed: 'March 10–18, or any nine days.',
    opening: ['Saint Joseph, guardian of the Redeemer, hear my prayer.', '(Pause quietly.)'],
    closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
    invocation: 'Saint Joseph, pray for us.',
    days: Array.from({ length: 9 }, (_, index) => ({
      theme: `Day ${index + 1} theme`,
      text: `Reflection for day ${index + 1}.`,
    })),
  };
}

function createValidPublishPayload() {
  return {
    slug: 'joseph',
    status: 'published' as const,
    name: 'Saint Joseph',
    subtitle: 'Husband of the Blessed Virgin Mary',
    feastMonth: 3,
    feastDay: 19,
    rank: 'Solemnity',
    lived: 'First century',
    patronOf: ['Fathers', 'Workers'],
    honours: 'Patron of the Universal Church',
    teaser: 'The quiet carpenter of Nazareth.',
    background:
      'Joseph was a carpenter of Nazareth, chosen to guard Jesus and Mary with steady faithfulness.',
    life: ['An angel spoke to Joseph in a dream and he obeyed without delay.'],
    messageQuote: 'Do as the angel of the Lord commanded.',
    messageSource: 'Matthew 1:24',
    messageText: 'Faithful obedience in hidden daily life.',
    portraitPath: VALID_PORTRAIT_A,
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
        note: 'Prayed in times of need',
        text: ['Remember, O most chaste spouse of the Virgin Mary.'],
      },
    ],
    novena: createValidNovenaFixture(),
  };
}

describe('Saint CMS schemas & slug helpers', () => {
  it('allows incomplete drafts with only name and feast day while requiring story (with optional portrait) for publish', () => {
    const minimalDraft = SaintDraftSchema.safeParse({
      slug: 'saint-clare',
      status: 'draft',
      name: 'Saint Clare',
      feastMonth: 8,
      feastDay: 11,
      portraitPath: null,
      background: '',
      life: [],
    });

    expect(minimalDraft.success).toBe(true);
    if (minimalDraft.success) {
      expect(minimalDraft.data.prayers).toEqual([]);
      expect(minimalDraft.data.novena).toBeNull();
      expect(minimalDraft.data.portraitPosX).toBe(50);
      expect(minimalDraft.data.portraitPosY).toBe(20);
    }

    const incompletePublish = SaintPublishSchema.safeParse({
      slug: 'saint-clare',
      status: 'published',
      name: 'Saint Clare',
      feastMonth: 8,
      feastDay: 11,
      portraitPath: null,
      background: 'Too short.',
      life: [],
    });

    expect(incompletePublish.success).toBe(false);

    const completePublishWithoutPortrait = SaveSaintInputSchema.safeParse({
      ...createValidPublishPayload(),
      portraitPath: null,
    });
    expect(completePublishWithoutPortrait.success).toBe(true);
    if (completePublishWithoutPortrait.success) {
      expect(completePublishWithoutPortrait.data.portraitPath).toBeNull();
    }

    const invalidPortraitPublish = SaintPublishSchema.safeParse({
      ...createValidPublishPayload(),
      portraitPath: 'not-a-uuid.jpg',
    });
    expect(invalidPortraitPublish.success).toBe(false);

    const completePublishWithUndefinedPortrait = SaveSaintInputSchema.safeParse({
      ...createValidPublishPayload(),
      portraitPath: undefined,
    });
    expect(completePublishWithUndefinedPortrait.success).toBe(true);
    if (completePublishWithUndefinedPortrait.success) {
      expect(completePublishWithUndefinedPortrait.data.portraitPath).toBeNull();
    }

    const completePublishWithBlankPortrait = SaintPublishSchema.safeParse({
      ...createValidPublishPayload(),
      portraitPath: '   ',
    });
    expect(completePublishWithBlankPortrait.success).toBe(true);
    if (completePublishWithBlankPortrait.success) {
      expect(completePublishWithBlankPortrait.data.portraitPath).toBeNull();
    }

    const pngPortraitPublish = SaveSaintInputSchema.safeParse({
      ...createValidPublishPayload(),
      portraitPath: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png',
    });
    expect(pngPortraitPublish.success).toBe(false);

    const traversalPortraitPublish = SaintPublishSchema.safeParse({
      ...createValidPublishPayload(),
      portraitPath: '../aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg',
    });
    expect(traversalPortraitPublish.success).toBe(false);

    const completePublish = SaveSaintInputSchema.safeParse(createValidPublishPayload());
    expect(completePublish.success).toBe(true);
  });

  it('rejects impossible calendar dates like Feb 30 and Apr 31 while accepting Feb 29', () => {
    const feb30 = SaveSaintInputSchema.safeParse({
      slug: 'feb-30-saint',
      status: 'draft',
      name: 'Sample Saint',
      feastMonth: 2,
      feastDay: 30,
      portraitPath: null,
    });
    expect(feb30.success).toBe(false);
    if (!feb30.success) {
      expect(feb30.error.issues[0]?.message).toContain('February only has 29 days');
    }

    const apr31 = SaintPublishSchema.safeParse({
      ...createValidPublishPayload(),
      feastMonth: 4,
      feastDay: 31,
    });
    expect(apr31.success).toBe(false);
    if (!apr31.success) {
      expect(apr31.error.issues[0]?.message).toContain('April only has 30 days');
    }

    const feb29 = SaintDraftSchema.safeParse({
      slug: 'leap-saint',
      status: 'draft',
      name: 'Leap Saint',
      feastMonth: 2,
      feastDay: 29,
      portraitPath: null,
    });
    expect(feb29.success).toBe(true);
  });

  it('enforces https:// sourceUrl, exact 9 novena days, and unique prayer slugs', () => {
    const httpUrl = SaveSaintInputSchema.safeParse({
      slug: 'saint-paul',
      status: 'draft',
      name: 'Saint Paul',
      feastMonth: 6,
      feastDay: 29,
      portraitPath: null,
      sourceUrl: 'http://insecure.example.com/paul',
    });
    expect(httpUrl.success).toBe(false);

    const blankUrl = SaveSaintInputSchema.safeParse({
      slug: 'saint-paul',
      status: 'draft',
      name: 'Saint Paul',
      feastMonth: 6,
      feastDay: 29,
      portraitPath: null,
      sourceUrl: '   ',
    });
    expect(blankUrl.success).toBe(true);
    if (blankUrl.success) {
      expect(blankUrl.data.sourceUrl).toBeNull();
    }

    const eightDaysNovena = SaintNovenaInputSchema.safeParse({
      ...createValidNovenaFixture(),
      days: createValidNovenaFixture().days.slice(0, 8),
    });
    expect(eightDaysNovena.success).toBe(false);

    const duplicatePrayerSlugs = SaveSaintInputSchema.safeParse({
      ...createValidPublishPayload(),
      prayers: [
        { slug: 'memorare', title: 'First Memorare', kind: 'Prayer', note: null, text: ['Line 1'] },
        { slug: 'memorare', title: 'Second Memorare', kind: 'Prayer', note: null, text: ['Line 2'] },
      ],
    });
    expect(duplicatePrayerSlugs.success).toBe(false);
  });

  it('strips diacritics and appends -2 / -3 suffixes cleanly via resolveUniqueSlug & deduplicatePrayerSlugs', () => {
    expect(resolveUniqueSlug('Saint Thérèse of Lisieux', [])).toBe('saint-therese-of-lisieux');
    expect(
      resolveUniqueSlug('Saint Thérèse of Lisieux', [
        'saint-therese-of-lisieux',
        'SAINT-THERESE-OF-LISIEUX-2',
      ]),
    ).toBe('saint-therese-of-lisieux-3');

    const deduped = deduplicatePrayerSlugs([
      { slug: 'prayer', title: 'Morning Prayer', kind: 'Prayer', note: null, text: ['A'] },
      { slug: 'prayer', title: 'Morning Prayer', kind: 'Prayer', note: null, text: ['B'] },
      { slug: '', title: 'Evening Prayer', kind: 'Prayer', note: null, text: ['C'] },
    ]);
    expect(deduped.map((p) => p.slug)).toEqual(['prayer', 'prayer-2', 'evening-prayer']);
  });
});

describe('Standalone novena CMS schemas', () => {
  it('allows partial drafts while enforcing complete opening, closing, invocation, and 9 days on publish', () => {
    const minimalDraft = StandaloneNovenaDraftSchema.safeParse({
      slug: 'sacred-heart',
      title: 'Novena to the Sacred Heart',
      status: 'draft',
    });

    expect(minimalDraft.success).toBe(true);
    if (minimalDraft.success) {
      expect(minimalDraft.data.opening).toEqual([]);
      expect(minimalDraft.data.closing).toEqual([DEFAULT_NOVENA_CLOSING]);
      expect(minimalDraft.data.invocation).toBe('');
      expect(minimalDraft.data.days).toEqual([]);
      expect(minimalDraft.data.sortOrder).toBe(0);
    }

    const incompletePublish = StandaloneNovenaPublishSchema.safeParse({
      slug: 'sacred-heart',
      title: 'Novena to the Sacred Heart',
      status: 'published',
      opening: [],
      invocation: '',
      days: [{ theme: 'Day 1', text: 'Only one day.' }],
    });
    expect(incompletePublish.success).toBe(false);

    const validPublish = SaveStandaloneNovenaInputSchema.safeParse({
      slug: 'sacred-heart',
      title: 'Novena to the Sacred Heart of Jesus',
      subtitle: 'Nine days of trust in Christ',
      whenPrayed: 'Before the Solemnity of the Sacred Heart, or any nine days.',
      status: 'published',
      opening: ['O most holy Heart of Jesus, fountain of every blessing.'],
      invocation: 'Sacred Heart of Jesus, I place all my trust in You.',
      days: Array.from({ length: 9 }, (_, index) => ({
        theme: `Day ${index + 1}`,
        text: `Reflection for day ${index + 1}.`,
      })),
    });

    expect(validPublish.success).toBe(true);
    if (validPublish.success) {
      expect(validPublish.data.closing).toEqual([DEFAULT_NOVENA_CLOSING]);
      expect(validPublish.data.sortOrder).toBe(0);
    }

    expect(
      resolveUniqueStandaloneNovenaSlug('Novena to the Holy Spirit', [
        'novena-to-the-holy-spirit',
      ]),
    ).toBe('novena-to-the-holy-spirit-2');
  });
});

describe('Admin saint Server Actions', () => {
  beforeEach(() => {
    mockRevalidatePath.mockReset();
    mockRevalidateTag.mockReset();
    mockRequireAdmin.mockReset();
  });

  it('saveSaintAction locks slug when published_at is set and cleans up replaced orphan portrait', async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: { id: VALID_SAINT_ID, slug: 'joseph-original' },
      error: null,
    });
    const storageRemoveMock = vi.fn().mockResolvedValue({ error: null });

    const singleLookupMock = vi.fn().mockResolvedValue({
      data: {
        id: VALID_SAINT_ID,
        slug: 'joseph-original',
        published_at: '2026-03-19T00:00:00Z',
        portrait_path: VALID_PORTRAIT_A,
      },
      error: null,
    });

    const refCheckMock = vi.fn().mockResolvedValue({
      data: null,
      error: null,
    });

    const updatePayloads: unknown[] = [];
    const fromMock = vi.fn().mockImplementation(() => ({
      select: (columns: string) => {
        if (columns.includes('published_at')) {
          return {
            eq: () => ({
              maybeSingle: singleLookupMock,
            }),
          };
        }
        return {
          eq: () => ({
            limit: () => ({
              maybeSingle: refCheckMock,
            }),
          }),
        };
      },
      update: (payload: unknown) => {
        updatePayloads.push(payload);
        return {
          eq: () => Promise.resolve({ error: null }),
        };
      },
    }));

    mockRequireAdmin.mockResolvedValue({
      user: { id: 'admin-1' },
      supabase: {
        from: fromMock,
        rpc: rpcMock,
        storage: {
          from: () => ({
            remove: storageRemoveMock,
          }),
        },
      },
    });

    const result = await saveSaintAction({
      ...createValidPublishPayload(),
      id: VALID_SAINT_ID,
      name: 'Saint Joseph Updated Name',
      slug: 'joseph-renamed',
      portraitPath: VALID_PORTRAIT_B,
    });

    expect(result).toEqual({
      ok: true,
      id: VALID_SAINT_ID,
      slug: 'joseph-original',
      status: 'published',
    });

    expect(rpcMock).toHaveBeenCalledWith(
      'admin_save_saint',
      expect.objectContaining({
        p_saint: expect.objectContaining({
          id: VALID_SAINT_ID,
          slug: 'joseph-original',
          feastMonth: 3,
          feastDay: 19,
          tintPrimary: '#4d371a',
          tintSecondary: '#271b0c',
          sourceUrl: 'https://example.org/saint-joseph',
        }),
        p_prayers: expect.arrayContaining([
          expect.objectContaining({ slug: 'memorare', title: 'Memorare to Saint Joseph' }),
        ]),
        p_novena: expect.objectContaining({
          title: 'Novena to Saint Joseph',
          whenPrayed: 'March 10–18, or any nine days.',
        }),
      }),
    );

    expect(updatePayloads).toEqual([{ portrait_has_thumb: true }]);
    expect(storageRemoveMock).toHaveBeenCalledWith([VALID_PORTRAIT_A, VALID_PORTRAIT_A_THUMB]);
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:saints');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:saint:joseph-original');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/saints');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/prayers');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/favourites');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/saints/joseph-original');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/saints/joseph-original/prayers');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/saints/joseph-original/novena');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/api/og/saint/joseph-original');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/saints');
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/admin/saints/${VALID_SAINT_ID}`);
  });

  it('saveSaintAction computes unique slug with -2 collision suffix on new draft and revalidates all routes', async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: { id: VALID_SAINT_ID, slug: 'therese-2' },
      error: null,
    });

    const updatePayloads: unknown[] = [];
    const fromMock = vi.fn().mockImplementation(() => ({
      select: () => Promise.resolve({
        data: [{ id: 'other-id', slug: 'therese' }],
        error: null,
      }),
      update: (payload: unknown) => {
        updatePayloads.push(payload);
        return {
          eq: () => Promise.resolve({ error: null }),
        };
      },
    }));

    mockRequireAdmin.mockResolvedValue({
      user: { id: 'admin-1' },
      supabase: {
        from: fromMock,
        rpc: rpcMock,
        storage: { from: () => ({ remove: vi.fn() }) },
      },
    });

    const result = await saveSaintAction({
      slug: 'therese',
      status: 'draft',
      name: 'Saint Thérèse',
      feastMonth: 10,
      feastDay: 1,
      portraitPath: null,
    });

    expect(result).toEqual({
      ok: true,
      id: VALID_SAINT_ID,
      slug: 'therese-2',
      status: 'draft',
    });

    expect(rpcMock).toHaveBeenCalledWith(
      'admin_save_saint',
      expect.objectContaining({
        p_saint: expect.objectContaining({
          slug: 'therese-2',
          status: 'draft',
        }),
      }),
    );
  });

  it('unpublishSaintAction preserves published_at by updating status without touching published_at', async () => {
    const updatePayloads: unknown[] = [];
    const fromMock = vi.fn().mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: VALID_SAINT_ID,
              slug: 'francis',
              published_at: '2026-01-15T12:00:00Z',
            },
            error: null,
          }),
        }),
      }),
      update: (payload: unknown) => {
        updatePayloads.push(payload);
        return {
          eq: () => Promise.resolve({ error: null }),
        };
      },
    }));

    mockRequireAdmin.mockResolvedValue({
      user: { id: 'admin-1' },
      supabase: { from: fromMock },
    });

    const result = await unpublishSaintAction({ id: VALID_SAINT_ID });

    expect(result).toEqual({
      ok: true,
      id: VALID_SAINT_ID,
      slug: 'francis',
      status: 'draft',
    });

    expect(updatePayloads).toEqual([
      {
        status: 'draft',
        updated_by: 'admin-1',
      },
    ]);
    expect(updatePayloads[0]).not.toHaveProperty('published_at');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:saints');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:saint:francis');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/saints/francis');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/api/og/saint/francis');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/saints');
  });

  it('deleteSaintAction deletes row, removes unreferenced portrait_path from saint-portraits, and revalidates', async () => {
    const storageRemoveMock = vi.fn().mockResolvedValue({ error: null });
    let selectCallCount = 0;

    const fromMock = vi.fn().mockImplementation(() => ({
      select: () => {
        selectCallCount += 1;
        if (selectCallCount === 1) {
          return {
            eq: () => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: VALID_SAINT_ID,
                  slug: 'padre-pio',
                  portrait_path: VALID_PORTRAIT_A,
                },
                error: null,
              }),
            }),
          };
        }
        return {
          eq: () => ({
            limit: () => ({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        };
      },
      delete: () => ({
        eq: () => Promise.resolve({ error: null }),
      }),
    }));

    mockRequireAdmin.mockResolvedValue({
      user: { id: 'admin-1' },
      supabase: {
        from: fromMock,
        storage: {
          from: () => ({
            remove: storageRemoveMock,
          }),
        },
      },
    });

    const result = await deleteSaintAction({ id: VALID_SAINT_ID });

    expect(result).toEqual({
      ok: true,
      id: VALID_SAINT_ID,
      slug: 'padre-pio',
    });
    expect(storageRemoveMock).toHaveBeenCalledWith([VALID_PORTRAIT_A, VALID_PORTRAIT_A_THUMB]);
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:saints');
    expect(mockRevalidateTag).toHaveBeenCalledWith('catalog:saint:padre-pio');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/saints/padre-pio');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/api/og/saint/padre-pio');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin/saints');
  });
});
