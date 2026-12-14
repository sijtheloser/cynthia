// @vitest-environment node
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clampRgbToMaxLuminance,
  detectSupportedImageFormat,
  extractDarkClampedTintsFromImage,
  generatePortraitThumbnailBuffer,
  getRelativeLuminance,
  MAX_PORTRAIT_HERO_PX,
  MAX_PORTRAIT_THUMB_PX,
  MAX_PORTRAIT_UPLOAD_BYTES,
  normalizePortraitBuffer,
  PORTRAIT_PATH_PATTERN,
} from '@/lib/saints/tint';
import { toPortraitThumbPath } from '@/lib/saints/format';

const mockRequireAdmin = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock('@/lib/auth/guards', () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

import {
  cleanupOrphanPortraitAction,
  uploadPortraitAction,
} from '@/app/admin/actions/upload-portrait';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function buildFtypBuffer(majorBrand: string, compatibleBrands: string[] = []): Uint8Array {
  const totalBytes = 16 + compatibleBrands.length * 4;
  const bytes = new Uint8Array(totalBytes);
  bytes[3] = totalBytes;
  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < 4; i += 1) {
      bytes[offset + i] = text.charCodeAt(i);
    }
  };
  writeAscii(4, 'ftyp');
  writeAscii(8, majorBrand);
  compatibleBrands.forEach((brand, index) => {
    writeAscii(16 + index * 4, brand);
  });
  return bytes;
}

describe('detectSupportedImageFormat', () => {
  it('recognizes JPEG, PNG, WebP, and HEIC/HEIF magic bytes', () => {
    expect(detectSupportedImageFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(
      detectSupportedImageFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe('png');
    expect(
      detectSupportedImageFormat(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x20, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe('webp');
    expect(detectSupportedImageFormat(buildFtypBuffer('heic'))).toBe('heic');
    expect(detectSupportedImageFormat(buildFtypBuffer('mif1', ['heic']))).toBe('heic');
    expect(detectSupportedImageFormat(buildFtypBuffer('avif', ['mif1']))).toBe('heic');
  });

  it('rejects SVG, GIF, HTML, PDF, plain text, and truncated buffers', () => {
    const encoder = new TextEncoder();
    expect(detectSupportedImageFormat(encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(detectSupportedImageFormat(encoder.encode('GIF89a'))).toBeNull();
    expect(detectSupportedImageFormat(encoder.encode('<!DOCTYPE html><html></html>'))).toBeNull();
    expect(detectSupportedImageFormat(encoder.encode('%PDF-1.7'))).toBeNull();
    expect(detectSupportedImageFormat(encoder.encode('hello world'))).toBeNull();
    expect(detectSupportedImageFormat(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(detectSupportedImageFormat(new Uint8Array(0))).toBeNull();
  });
});

describe('clampRgbToMaxLuminance & extractDarkClampedTintsFromImage', () => {
  it('strictly clamps luminance <= 0.18 and tints bright neutrals toward Marian royal', () => {
    const whiteClamped = clampRgbToMaxLuminance(255, 255, 255, 0.18);
    expect(whiteClamped.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(whiteClamped.luminance).toBeLessThanOrEqual(0.18);
    expect(getRelativeLuminance(whiteClamped.r, whiteClamped.g, whiteClamped.b)).toBeLessThanOrEqual(0.18);
    expect(whiteClamped.b).toBeGreaterThan(whiteClamped.r);

    const yellowClamped = clampRgbToMaxLuminance(255, 235, 59, 0.18);
    expect(yellowClamped.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(yellowClamped.luminance).toBeLessThanOrEqual(0.18);
    expect(getRelativeLuminance(yellowClamped.r, yellowClamped.g, yellowClamped.b)).toBeLessThanOrEqual(0.18);
  });

  it('extracts dark-clamped primary and secondary hex tints for white, yellow, and blue images', async () => {
    const colors = [
      { r: 255, g: 255, b: 255 },
      { r: 255, g: 235, b: 59 },
      { r: 18, g: 56, b: 112 },
    ];

    for (const bg of colors) {
      const pngBuffer = await sharp({
        create: {
          width: 64,
          height: 64,
          channels: 3,
          background: bg,
        },
      })
        .png()
        .toBuffer();

      const { tintPrimary, tintSecondary } = await extractDarkClampedTintsFromImage(pngBuffer);
      expect(tintPrimary).toMatch(/^#[0-9a-f]{6}$/);
      expect(tintSecondary).toMatch(/^#[0-9a-f]{6}$/);

      const [pR, pG, pB] = hexToRgb(tintPrimary);
      const [sR, sG, sB] = hexToRgb(tintSecondary);
      expect(getRelativeLuminance(pR, pG, pB)).toBeLessThanOrEqual(0.18);
      expect(getRelativeLuminance(sR, sG, sB)).toBeLessThanOrEqual(0.18);
    }
  });
});

describe('normalizePortraitBuffer & generatePortraitThumbnailBuffer', () => {
  it('resizes hero to <= 960px and thumbnail to <= 256px baseline JPEGs, and strips EXIF metadata', async () => {
    const inputWithExif = await sharp({
      create: {
        width: 2200,
        height: 1800,
        channels: 3,
        background: { r: 165, g: 120, b: 84 },
      },
    })
      .withMetadata({
        exif: {
          IFD0: {
            ImageDescription: 'GPS-secret',
          },
        },
      })
      .jpeg({ quality: 92 })
      .toBuffer();

    const inputMeta = await sharp(inputWithExif).metadata();
    expect(inputMeta.exif).toBeDefined();

    const normalized = await normalizePortraitBuffer(inputWithExif);
    const outMeta = await sharp(normalized.jpegBuffer).metadata();
    const thumbMeta = await sharp(normalized.thumbBuffer).metadata();

    expect(MAX_PORTRAIT_HERO_PX).toBe(960);
    expect(MAX_PORTRAIT_THUMB_PX).toBe(256);

    expect(outMeta.format).toBe('jpeg');
    expect(outMeta.isProgressive).toBe(false);
    expect(outMeta.width).toBe(960);
    expect(outMeta.height).toBeLessThanOrEqual(MAX_PORTRAIT_HERO_PX);
    expect(outMeta.width).toBe(normalized.width);
    expect(outMeta.height).toBe(normalized.height);
    expect(outMeta.exif).toBeUndefined();

    expect(thumbMeta.format).toBe('jpeg');
    expect(thumbMeta.isProgressive).toBe(false);
    expect(thumbMeta.width).toBe(256);
    expect(thumbMeta.height).toBeLessThanOrEqual(MAX_PORTRAIT_THUMB_PX);
    expect(thumbMeta.exif).toBeUndefined();

    expect(normalized.tintPrimary).toMatch(/^#[0-9a-f]{6}$/);
    expect(normalized.tintSecondary).toMatch(/^#[0-9a-f]{6}$/);

    const directThumb = await generatePortraitThumbnailBuffer(inputWithExif);
    const directThumbMeta = await sharp(directThumb).metadata();
    expect(directThumbMeta.format).toBe('jpeg');
    expect(directThumbMeta.isProgressive).toBe(false);
    expect(directThumbMeta.width).toBe(256);
    expect(directThumbMeta.height).toBe(209);
  });
});

describe('uploadPortraitAction & cleanupOrphanPortraitAction', () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  function createMockSupabase({ referencedPaths = [] as string[] } = {}) {
    const upload = vi.fn(async () => ({ error: null }));
    const remove = vi.fn(async () => ({ error: null }));
    const maybeSingle = vi.fn();

    const from = vi.fn((table: string) => {
      if (table !== 'saints') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => ({
          eq: (_col: string, val: string) => ({
            limit: () => ({
              maybeSingle: async () => {
                maybeSingle(val);
                return {
                  data: referencedPaths.includes(val) ? { id: 'saint-ref-id' } : null,
                  error: null,
                };
              },
            }),
          }),
        }),
      };
    });

    const storage = {
      from: vi.fn((bucket: string) => {
        if (bucket !== 'saint-portraits') {
          throw new Error(`Unexpected bucket: ${bucket}`);
        }
        return { upload, remove };
      }),
    };

    return { supabase: { from, storage }, upload, remove, maybeSingle };
  }

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    mockRequireAdmin.mockReset();
    mockRevalidatePath.mockReset();
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
  });

  it('rejects oversized uploads and spoofed non-image files even with .jpg name', async () => {
    const { supabase, upload } = createMockSupabase();
    mockRequireAdmin.mockResolvedValue({ supabase, user: { id: 'admin-1' } });

    const oversizedBytes = new Uint8Array(MAX_PORTRAIT_UPLOAD_BYTES + 1);
    const oversizedFile = new File([oversizedBytes], 'huge.jpg', { type: 'image/jpeg' });
    const oversizedForm = new FormData();
    oversizedForm.set('file', oversizedFile);

    const oversizedResult = await uploadPortraitAction(oversizedForm);
    expect(oversizedResult).toEqual({
      ok: false,
      error: 'Portrait must be 15 MB or smaller.',
    });
    expect(upload).not.toHaveBeenCalled();

    const spoofedSvg = new File(['<svg><script>alert(1)</script></svg>'], 'portrait.jpg', {
      type: 'image/jpeg',
    });
    const spoofedForm = new FormData();
    spoofedForm.set('file', spoofedSvg);

    const spoofedResult = await uploadPortraitAction(spoofedForm);
    expect(spoofedResult.ok).toBe(false);
    if (!spoofedResult.ok) {
      expect(spoofedResult.error).toContain('Unsupported image format');
    }
    expect(upload).not.toHaveBeenCalled();
  });

  it('uploads normalized <uuid>.jpg + <uuid>-thumb.jpg, rolls back hero if thumb upload fails, and dual-deletes unreferenced orphans', async () => {
    const pngBytes = await sharp({
      create: {
        width: 240,
        height: 300,
        channels: 3,
        background: { r: 220, g: 210, b: 195 },
      },
    })
      .png()
      .toBuffer();

    const orphanPrev = '11111111-1111-4111-8111-111111111111.jpg';
    const orphanPrevThumb = '11111111-1111-4111-8111-111111111111-thumb.jpg';
    const referencedPrev = '22222222-2222-4222-8222-222222222222.jpg';

    const mock1 = createMockSupabase({ referencedPaths: [referencedPrev] });
    mockRequireAdmin.mockResolvedValueOnce({ supabase: mock1.supabase, user: { id: 'admin-1' } });

    const form1 = new FormData();
    form1.set('file', new File([new Uint8Array(pngBytes)], 'saint.png', { type: 'image/png' }));
    form1.set('previousPortraitPath', orphanPrev);

    const res1 = await uploadPortraitAction(form1);
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      const thumbPath = toPortraitThumbPath(res1.portraitPath);
      expect(res1.portraitPath).toMatch(PORTRAIT_PATH_PATTERN);
      expect(thumbPath).toBe(res1.portraitPath.replace('.jpg', '-thumb.jpg'));
      expect(res1.portraitUrl).toBe(
        `https://example.supabase.co/storage/v1/object/public/saint-portraits/${res1.portraitPath}`,
      );
      expect(res1.width).toBe(240);
      expect(res1.height).toBe(300);
      expect(mock1.upload).toHaveBeenCalledTimes(2);
      expect(mock1.upload).toHaveBeenNthCalledWith(
        1,
        res1.portraitPath,
        expect.any(Buffer),
        expect.objectContaining({
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: false,
        }),
      );
      expect(mock1.upload).toHaveBeenNthCalledWith(
        2,
        thumbPath,
        expect.any(Buffer),
        expect.objectContaining({
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: false,
        }),
      );
    }
    expect(mock1.remove).toHaveBeenCalledWith([orphanPrev, orphanPrevThumb]);
    expect(mockRevalidatePath).toHaveBeenCalledWith('/admin');

    const mock2 = createMockSupabase({ referencedPaths: [referencedPrev] });
    mockRequireAdmin.mockResolvedValueOnce({ supabase: mock2.supabase, user: { id: 'admin-1' } });

    const form2 = new FormData();
    form2.set('file', new File([new Uint8Array(pngBytes)], 'saint.png', { type: 'image/png' }));
    form2.set('previousPortraitPath', referencedPrev);

    const res2 = await uploadPortraitAction(form2);
    expect(res2.ok).toBe(true);
    expect(mock2.remove).not.toHaveBeenCalled();

    const mockRollback = createMockSupabase();
    mockRollback.upload
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { message: 'thumb upload failed' } as unknown as null });
    mockRequireAdmin.mockResolvedValueOnce({
      supabase: mockRollback.supabase,
      user: { id: 'admin-1' },
    });

    const formRollback = new FormData();
    formRollback.set(
      'file',
      new File([new Uint8Array(pngBytes)], 'saint.png', { type: 'image/png' }),
    );
    const resRollback = await uploadPortraitAction(formRollback);
    expect(resRollback).toEqual({
      ok: false,
      error: 'Could not upload portrait. Please try again.',
    });
    expect(mockRollback.remove).toHaveBeenCalledTimes(1);
    const rolledBackPaths = (mockRollback.remove.mock.calls as unknown[][])[0]?.[0] as string[];
    expect(rolledBackPaths).toHaveLength(1);
    expect(rolledBackPaths[0]).toMatch(PORTRAIT_PATH_PATTERN);

    const mock3 = createMockSupabase({ referencedPaths: [referencedPrev] });
    mockRequireAdmin.mockResolvedValue({ supabase: mock3.supabase, user: { id: 'admin-1' } });

    const skipCleanup = await cleanupOrphanPortraitAction({ portraitPath: referencedPrev });
    expect(skipCleanup).toEqual({ ok: true, deleted: false });
    expect(mock3.remove).not.toHaveBeenCalled();

    const doCleanup = await cleanupOrphanPortraitAction({ portraitPath: orphanPrev });
    expect(doCleanup).toEqual({ ok: true, deleted: true });
    expect(mock3.remove).toHaveBeenCalledWith([orphanPrev, orphanPrevThumb]);
  });
});
