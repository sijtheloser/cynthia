import sharp from 'sharp';

export const MAX_PORTRAIT_UPLOAD_BYTES = 15 * 1024 * 1024;
export const MAX_PORTRAIT_BUCKET_BYTES = 5 * 1024 * 1024;
export const MAX_PORTRAIT_HERO_PX = 960;
export const MAX_PORTRAIT_THUMB_PX = 256;
export const PORTRAIT_PATH_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i;

export type SupportedPortraitFormat = 'jpeg' | 'png' | 'webp' | 'heic';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const HEIC_COMPATIBLE_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'mif1',
  'msf1',
]);

const DEFAULT_TINT_PRIMARY = '#0a2a59';
const DEFAULT_TINT_SECONDARY = '#1c4478';
const MARIAN_ROYAL_RGB = { r: 10, g: 42, b: 89 } as const;
const JPEG_QUALITIES = [85, 76, 68, 58, 48] as const;

function readAscii4(bytes: Uint8Array, offset: number): string {
  if (offset < 0 || offset + 4 > bytes.length) {
    return '';
  }
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

/**
 * Validates supported image container magic bytes without trusting HTTP headers or file extensions.
 */
export function detectSupportedImageFormat(bytes: Uint8Array): SupportedPortraitFormat | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }

  if (
    bytes.length >= PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((expectedByte, index) => bytes[index] === expectedByte)
  ) {
    return 'png';
  }

  if (
    bytes.length >= 12 &&
    readAscii4(bytes, 0) === 'RIFF' &&
    readAscii4(bytes, 8) === 'WEBP'
  ) {
    return 'webp';
  }

  if (bytes.length >= 12 && readAscii4(bytes, 4) === 'ftyp') {
    const majorBrand = readAscii4(bytes, 8).toLowerCase();
    if (HEIC_COMPATIBLE_BRANDS.has(majorBrand)) {
      return 'heic';
    }

    const scanLimit = Math.min(bytes.length, 64);
    for (let offset = 16; offset + 4 <= scanLimit; offset += 4) {
      const compatBrand = readAscii4(bytes, offset).toLowerCase();
      if (HEIC_COMPATIBLE_BRANDS.has(compatBrand)) {
        return 'heic';
      }
    }
  }

  return null;
}

function clampChannel(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, value));
}

function toHexChannel(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Computes WCAG 2.1 relative luminance (0..1) for an sRGB color.
 */
export function getRelativeLuminance(r: number, g: number, b: number): number {
  const linearize = (channel: number) => {
    const normalized = clampChannel(channel) / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : Math.pow((normalized + 0.055) / 1.055, 2.4);
  };

  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/**
 * Clamps an RGB color so its WCAG 2.1 relative luminance never exceeds `maxLuminance`.
 * Near-achromatic bright/grey values blend toward Marian royal blue before darkening.
 */
export function clampRgbToMaxLuminance(
  r: number,
  g: number,
  b: number,
  maxLuminance = 0.18,
): { r: number; g: number; b: number; hex: string; luminance: number } {
  const safeMax = Number.isFinite(maxLuminance) ? Math.max(0, Math.min(1, maxLuminance)) : 0.18;
  if (safeMax <= 0) {
    return { r: 0, g: 0, b: 0, hex: '#000000', luminance: 0 };
  }

  let nr = clampChannel(r);
  let ng = clampChannel(g);
  let nb = clampChannel(b);

  const spread = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);
  if (spread < 12 && getRelativeLuminance(nr, ng, nb) > safeMax) {
    nr = 0.45 * nr + 0.55 * MARIAN_ROYAL_RGB.r;
    ng = 0.45 * ng + 0.55 * MARIAN_ROYAL_RGB.g;
    nb = 0.45 * nb + 0.55 * MARIAN_ROYAL_RGB.b;
  }

  let cr = Math.round(nr);
  let cg = Math.round(ng);
  let cb = Math.round(nb);

  if (getRelativeLuminance(cr, cg, cb) > safeMax) {
    let low = 0;
    let high = 1;
    for (let iteration = 0; iteration < 32; iteration += 1) {
      const mid = (low + high) / 2;
      if (getRelativeLuminance(nr * mid, ng * mid, nb * mid) <= safeMax) {
        low = mid;
      } else {
        high = mid;
      }
    }

    cr = Math.min(255, Math.round(nr * low));
    cg = Math.min(255, Math.round(ng * low));
    cb = Math.min(255, Math.round(nb * low));

    while (getRelativeLuminance(cr, cg, cb) > safeMax && (cr > 0 || cg > 0 || cb > 0)) {
      if (cr >= cg && cr >= cb && cr > 0) {
        cr -= 1;
      } else if (cg >= cr && cg >= cb && cg > 0) {
        cg -= 1;
      } else if (cb > 0) {
        cb -= 1;
      }
    }
  }

  const luminance = getRelativeLuminance(cr, cg, cb);
  const hex = `#${toHexChannel(cr)}${toHexChannel(cg)}${toHexChannel(cb)}`;
  return { r: cr, g: cg, b: cb, hex, luminance };
}

function averageRgbRegion(
  raw: Buffer,
  width: number,
  startRow: number,
  endRow: number,
  startCol: number,
  endCol: number,
): { r: number; g: number; b: number } | null {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let row = startRow; row <= endRow; row += 1) {
    for (let col = startCol; col <= endCol; col += 1) {
      const idx = (row * width + col) * 3;
      if (idx + 2 >= raw.length) {
        continue;
      }
      sumR += raw[idx];
      sumG += raw[idx + 1];
      sumB += raw[idx + 2];
      count += 1;
    }
  }

  if (count === 0) {
    return null;
  }

  return {
    r: sumR / count,
    g: sumG / count,
    b: sumB / count,
  };
}

/**
 * Extracts dark-clamped primary and secondary gradient tints (WCAG luminance <= 0.18)
 * from an image buffer, falling back to Marian royal defaults if extraction yields empty.
 */
export async function extractDarkClampedTintsFromImage(
  imageBuffer: Buffer,
): Promise<{ tintPrimary: string; tintSecondary: string }> {
  try {
    const raw = await sharp(imageBuffer)
      .rotate()
      .resize(16, 16, { fit: 'cover' })
      .removeAlpha()
      .raw()
      .toBuffer();

    if (raw.length < 3) {
      return { tintPrimary: DEFAULT_TINT_PRIMARY, tintSecondary: DEFAULT_TINT_SECONDARY };
    }

    const upperCenter =
      averageRgbRegion(raw, 16, 1, 10, 2, 13) ?? averageRgbRegion(raw, 16, 0, 15, 0, 15);
    const lowerRegion =
      averageRgbRegion(raw, 16, 8, 15, 0, 15) ?? upperCenter;

    if (!upperCenter || !lowerRegion) {
      return { tintPrimary: DEFAULT_TINT_PRIMARY, tintSecondary: DEFAULT_TINT_SECONDARY };
    }

    const primary = clampRgbToMaxLuminance(upperCenter.r, upperCenter.g, upperCenter.b, 0.18);
    const secondaryTargetLum = Math.min(0.11, Math.max(0.02, primary.luminance * 0.72));
    const secondary = clampRgbToMaxLuminance(
      lowerRegion.r * 0.72,
      lowerRegion.g * 0.72,
      lowerRegion.b * 0.72,
      secondaryTargetLum,
    );

    return {
      tintPrimary: primary.hex,
      tintSecondary: secondary.hex,
    };
  } catch {
    return { tintPrimary: DEFAULT_TINT_PRIMARY, tintSecondary: DEFAULT_TINT_SECONDARY };
  }
}

export interface NormalizedPortraitResult {
  jpegBuffer: Buffer;
  thumbBuffer: Buffer;
  width: number;
  height: number;
  tintPrimary: string;
  tintSecondary: string;
}

/**
 * Generates an immutable <= 256px baseline JPEG thumbnail preserving aspect ratio
 * (`fit: 'inside'`) so CSS `object-position` focal points remain accurate.
 */
export async function generatePortraitThumbnailBuffer(inputBuffer: Buffer): Promise<Buffer> {
  return sharp(inputBuffer, { limitInputPixels: 100_000_000 })
    .rotate()
    .resize({
      width: MAX_PORTRAIT_THUMB_PX,
      height: MAX_PORTRAIT_THUMB_PX,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .jpeg({
      quality: 78,
      progressive: false,
      optimiseCoding: true,
    })
    .toBuffer();
}

/**
 * Strips EXIF/GPS/XMP metadata, auto-orients, constrains hero dimensions to <= 960px
 * and thumbnail dimensions to <= 256px, encodes baseline JPEGs within the 5 MB bucket
 * limit, and extracts dark-clamped tints.
 */
export async function normalizePortraitBuffer(
  inputBuffer: Buffer,
): Promise<NormalizedPortraitResult> {
  const basePipeline = sharp(inputBuffer, { limitInputPixels: 100_000_000 })
    .rotate()
    .resize({
      width: MAX_PORTRAIT_HERO_PX,
      height: MAX_PORTRAIT_HERO_PX,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .flatten({ background: { r: 255, g: 255, b: 255 } });

  let jpegBuffer: Buffer | null = null;

  for (const quality of JPEG_QUALITIES) {
    const candidate = await basePipeline
      .clone()
      .jpeg({
        quality,
        progressive: false,
        optimiseCoding: true,
        trellisQuantisation: true,
        overshootDeringing: true,
      })
      .toBuffer();

    jpegBuffer = candidate;
    if (candidate.byteLength <= MAX_PORTRAIT_BUCKET_BYTES) {
      break;
    }
  }

  if (!jpegBuffer || jpegBuffer.byteLength > MAX_PORTRAIT_BUCKET_BYTES) {
    throw new Error('Normalized portrait exceeds the 5 MB storage limit.');
  }

  const [metadata, { tintPrimary, tintSecondary }, thumbBuffer] = await Promise.all([
    sharp(jpegBuffer).metadata(),
    extractDarkClampedTintsFromImage(jpegBuffer),
    generatePortraitThumbnailBuffer(jpegBuffer),
  ]);

  if (!metadata.width || !metadata.height) {
    throw new Error('Could not determine normalized portrait dimensions.');
  }

  return {
    jpegBuffer,
    thumbBuffer,
    width: metadata.width,
    height: metadata.height,
    tintPrimary,
    tintSecondary,
  };
}
