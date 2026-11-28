import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/guards';
import { formatFeastLabel, getSaintMonogram } from '@/lib/saints/format';
import type { PublicSaintOgPreview } from '@/lib/saints/queries';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SlugParamSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(120);

const FormatParamSchema = z.enum(['card']).nullable();

const PORTRAIT_PATH_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i;

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

const OG_JPEG_TARGET_MAX_BYTES = 195_000;
const OG_JPEG_QUALITIES = [82, 74, 66, 58, 50, 42] as const;

type SatoriFontWeight = 400 | 500;
type SatoriFontStyle = 'normal' | 'italic';

interface LoadedFont {
  name: string;
  data: ArrayBuffer;
  weight: SatoriFontWeight;
  style: SatoriFontStyle;
}

let cachedFontsPromise: Promise<LoadedFont[]> | null = null;

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return copy.buffer;
}

async function loadOgFonts(): Promise<LoadedFont[]> {
  if (!cachedFontsPromise) {
    const fontsDir = path.join(process.cwd(), 'src', 'assets', 'fonts');
    cachedFontsPromise = Promise.all([
      readFile(path.join(fontsDir, 'EBGaramond-Regular.ttf')),
      readFile(path.join(fontsDir, 'EBGaramond-Medium.ttf')),
      readFile(path.join(fontsDir, 'EBGaramond-Italic.ttf')),
      readFile(path.join(fontsDir, 'EBGaramond-LatinExt-Regular.ttf')),
    ])
      .then(([regular, medium, italic, latinExt]) => [
        { name: 'EB Garamond', data: toArrayBuffer(regular), weight: 400 as const, style: 'normal' as const },
        { name: 'EB Garamond', data: toArrayBuffer(medium), weight: 500 as const, style: 'normal' as const },
        { name: 'EB Garamond', data: toArrayBuffer(italic), weight: 400 as const, style: 'italic' as const },
        {
          name: 'EB Garamond LatinExt',
          data: toArrayBuffer(latinExt),
          weight: 400 as const,
          style: 'normal' as const,
        },
      ])
      .catch((error) => {
        cachedFontsPromise = null;
        throw error;
      });
  }

  return cachedFontsPromise;
}

function sanitizeHexColor(raw: string | null | undefined, fallback: string): string {
  const trimmed = raw?.trim();
  return trimmed && HEX_COLOR_PATTERN.test(trimmed) ? trimmed : fallback;
}

function truncateText(raw: string, maxLen: number): string {
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (!normalized || normalized.length <= maxLen) {
    return normalized;
  }

  const slice = normalized.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const cutoff = lastSpace > Math.floor(maxLen * 0.5) ? slice.slice(0, lastSpace) : slice;
  return `${cutoff.replace(/[.,;:!?-]+$/, '')}…`;
}

async function loadPortraitDataUrl(portraitPath: string | null): Promise<string | null> {
  if (!portraitPath || !PORTRAIT_PATH_PATTERN.test(portraitPath)) {
    return null;
  }

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return null;
  }

  try {
    const portraitUrl = `${baseUrl}/storage/v1/object/public/saint-portraits/${portraitPath}`;
    const response = await fetch(portraitUrl, {
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      return null;
    }

    const inputBuffer = Buffer.from(await response.arrayBuffer());
    const resized = await sharp(inputBuffer)
      .rotate()
      .resize({ width: 520, height: 630, fit: 'cover' })
      .jpeg({ quality: 80 })
      .toBuffer();

    return `data:image/jpeg;base64,${resized.toString('base64')}`;
  } catch {
    return null;
  }
}

function getQuoteCardFontSize(quoteLength: number): number {
  if (quoteLength <= 85) return 54;
  if (quoteLength <= 150) return 46;
  if (quoteLength <= 230) return 38;
  return 32;
}

function renderQuoteCardImage(
  preview: PublicSaintOgPreview,
  quote: string,
  portraitDataUrl: string | null,
  fonts: LoadedFont[],
): ImageResponse {
  const tintPrimary = sanitizeHexColor(preview.tint_primary, '#0a2a59');
  const tintSecondary = sanitizeHexColor(preview.tint_secondary, '#1c4478');
  const feastLabel = formatFeastLabel(preview.feast_month, preview.feast_day).toUpperCase();
  const monogram = getSaintMonogram(preview.name);
  const displayQuote = truncateText(quote, 320);
  const quoteFontSize = getQuoteCardFontSize(displayQuote.length);
  const sourceLabel = preview.message_source?.trim() || null;
  const subtitleLabel = preview.subtitle?.trim() || null;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          padding: '64px',
          background: `linear-gradient(155deg, ${tintPrimary} 0%, ${tintSecondary} 62%, #081830 100%)`,
          color: '#ffffff',
          fontFamily: '"EB Garamond", "EB Garamond LatinExt"',
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            borderRadius: '32px',
            border: '2px solid rgba(229, 188, 98, 0.38)',
            background: 'rgba(8, 24, 48, 0.22)',
            padding: '56px 56px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                borderRadius: '9999px',
                border: '1px solid rgba(229, 188, 98, 0.45)',
                background: 'rgba(214, 166, 68, 0.16)',
                padding: '10px 22px',
                fontSize: 20,
                fontWeight: 500,
                letterSpacing: '0.16em',
                color: '#e5bc62',
              }}
            >
              {feastLabel || 'SAINTLY'}
            </div>

            <div
              style={{
                display: 'flex',
                fontSize: 22,
                fontWeight: 500,
                letterSpacing: '0.26em',
                color: '#e5bc62',
              }}
            >
              SAINTLY
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: '30px',
              padding: '24px 8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '188px',
                height: '188px',
                borderRadius: '9999px',
                overflow: 'hidden',
                border: '3px solid rgba(229, 188, 98, 0.68)',
                background: `linear-gradient(155deg, ${tintPrimary}, ${tintSecondary})`,
              }}
            >
              {portraitDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={portraitDataUrl}
                  alt={preview.name}
                  width={188}
                  height={188}
                  style={{
                    width: '188px',
                    height: '188px',
                    objectFit: 'cover',
                    borderRadius: '9999px',
                  }}
                />
              ) : (
                <div
                  style={{
                    display: 'flex',
                    fontSize: 88,
                    fontStyle: 'italic',
                    color: 'rgba(244, 246, 250, 0.85)',
                  }}
                >
                  {monogram}
                </div>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                fontSize: quoteFontSize,
                fontStyle: 'italic',
                lineHeight: 1.32,
                color: '#ffffff',
                maxWidth: '820px',
                justifyContent: 'center',
              }}
            >
              “{displayQuote}”
            </div>

            {sourceLabel ? (
              <div
                style={{
                  display: 'flex',
                  fontSize: 24,
                  fontWeight: 500,
                  color: '#e5bc62',
                  letterSpacing: '0.03em',
                }}
              >
                — {sourceLabel}
              </div>
            ) : null}
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
              borderTop: '1px solid rgba(229, 188, 98, 0.32)',
              paddingTop: '28px',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 38,
                fontWeight: 500,
                color: '#ffffff',
                textAlign: 'center',
              }}
            >
              {preview.name}
            </div>
            {subtitleLabel ? (
              <div
                style={{
                  display: 'flex',
                  fontSize: 22,
                  color: '#d4dfee',
                  textAlign: 'center',
                }}
              >
                {truncateText(subtitleLabel, 90)}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      fonts,
    },
  );
}

function renderWhatsappOgImage(
  preview: PublicSaintOgPreview,
  portraitDataUrl: string | null,
  fonts: LoadedFont[],
): ImageResponse {
  const tintPrimary = sanitizeHexColor(preview.tint_primary, '#0a2a59');
  const tintSecondary = sanitizeHexColor(preview.tint_secondary, '#1c4478');
  const feastLabel = formatFeastLabel(preview.feast_month, preview.feast_day).toUpperCase();
  const monogram = getSaintMonogram(preview.name);
  const quote = preview.message_quote?.trim() || null;
  const excerpt = quote
    ? `“${truncateText(quote, 170)}”`
    : truncateText(
        preview.teaser?.trim() ||
          preview.fallback_excerpt?.trim() ||
          'Read their story, prayers, and nine-day novena on SAINTLY.',
        170,
      );
  const subtitleLabel = preview.subtitle?.trim() || null;
  const titleFontSize = preview.name.length > 26 ? 44 : 52;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'row',
          background: `linear-gradient(145deg, ${tintPrimary} 0%, #081830 100%)`,
          color: '#ffffff',
          fontFamily: '"EB Garamond", "EB Garamond LatinExt"',
        }}
      >
        <div
          style={{
            width: '430px',
            height: '630px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            background: `linear-gradient(160deg, ${tintPrimary} 0%, ${tintSecondary} 100%)`,
            borderRight: '2px solid rgba(229, 188, 98, 0.38)',
            overflow: 'hidden',
          }}
        >
          {portraitDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={portraitDataUrl}
              alt={preview.name}
              width={430}
              height={630}
              style={{
                width: '430px',
                height: '630px',
                objectFit: 'cover',
              }}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                width: '240px',
                height: '240px',
                borderRadius: '9999px',
                border: '2px solid rgba(229, 188, 98, 0.45)',
                background: 'rgba(8, 24, 48, 0.25)',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 136,
                fontStyle: 'italic',
                color: 'rgba(244, 246, 250, 0.84)',
              }}
            >
              {monogram}
            </div>
          )}
        </div>

        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '48px 54px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                borderRadius: '9999px',
                border: '1px solid rgba(229, 188, 98, 0.45)',
                background: 'rgba(214, 166, 68, 0.16)',
                padding: '8px 18px',
                fontSize: 19,
                fontWeight: 500,
                letterSpacing: '0.14em',
                color: '#e5bc62',
              }}
            >
              {feastLabel || 'FEAST DAY'}
            </div>

            <div
              style={{
                display: 'flex',
                fontSize: 20,
                fontWeight: 500,
                letterSpacing: '0.24em',
                color: '#e5bc62',
              }}
            >
              SAINTLY
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: titleFontSize,
                fontWeight: 500,
                lineHeight: 1.12,
                color: '#ffffff',
              }}
            >
              {preview.name}
            </div>

            {subtitleLabel ? (
              <div
                style={{
                  display: 'flex',
                  fontSize: 23,
                  lineHeight: 1.32,
                  color: '#8ba9cd',
                }}
              >
                {truncateText(subtitleLabel, 96)}
              </div>
            ) : null}

            <div
              style={{
                display: 'flex',
                fontSize: 27,
                fontStyle: quote ? 'italic' : 'normal',
                lineHeight: 1.36,
                color: '#f4f6fa',
                marginTop: '6px',
              }}
            >
              {excerpt}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderTop: '1px solid rgba(229, 188, 98, 0.28)',
              paddingTop: '18px',
              fontSize: 19,
              color: '#d4dfee',
            }}
          >
            <div style={{ display: 'flex' }}>Saint stories, prayers &amp; nine-day novenas</div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts,
    },
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug: rawSlug } = await context.params;
  const parsedSlug = SlugParamSchema.safeParse(rawSlug);

  if (!parsedSlug.success) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  const requestUrl = new URL(request.url, 'http://localhost');
  const parsedFormat = FormatParamSchema.safeParse(requestUrl.searchParams.get('format'));

  if (!parsedFormat.success) {
    return new Response('Invalid format', {
      status: 400,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  const slug = parsedSlug.data;
  const format = parsedFormat.data;

  if (format === 'card') {
    const { supabase, user } = await getCurrentUser();
    if (!user) {
      return new Response('Unauthorized', {
        status: 401,
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    const { data, error } = await supabase.rpc('get_saint_og_preview', { p_slug: slug });
    if (error) {
      console.error('og saint card rpc failed', error.code);
      return new Response('Failed to load saint preview', {
        status: 500,
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    const preview = (data?.[0] ?? null) as PublicSaintOgPreview | null;
    const quote = preview?.message_quote?.trim();

    if (!preview || !quote) {
      return new Response('Not Found', {
        status: 404,
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    const [fonts, portraitDataUrl] = await Promise.all([
      loadOgFonts(),
      loadPortraitDataUrl(preview.portrait_path),
    ]);

    const imageResponse = renderQuoteCardImage(preview, quote, portraitDataUrl, fonts);
    const pngBuffer = await imageResponse.arrayBuffer();

    return new Response(new Uint8Array(pngBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Content-Length': String(pngBuffer.byteLength),
        'Cache-Control': 'private, no-store',
        'Content-Disposition': `inline; filename="${preview.slug}-quote-card.png"`,
      },
    });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('get_saint_og_preview', { p_slug: slug });

  if (error) {
    console.error('og saint preview rpc failed', error.code);
    return new Response('Failed to load saint preview', {
      status: 500,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  const preview = (data?.[0] ?? null) as PublicSaintOgPreview | null;
  if (!preview) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  const [fonts, portraitDataUrl] = await Promise.all([
    loadOgFonts(),
    loadPortraitDataUrl(preview.portrait_path),
  ]);

  const imageResponse = renderWhatsappOgImage(preview, portraitDataUrl, fonts);
  const pngBuffer = Buffer.from(await imageResponse.arrayBuffer());

  let jpegBuffer = await sharp(pngBuffer)
    .jpeg({ quality: OG_JPEG_QUALITIES[0], mozjpeg: true })
    .toBuffer();

  for (const quality of OG_JPEG_QUALITIES.slice(1)) {
    if (jpegBuffer.byteLength < OG_JPEG_TARGET_MAX_BYTES) {
      break;
    }
    jpegBuffer = await sharp(pngBuffer).jpeg({ quality, mozjpeg: true }).toBuffer();
  }

  return new Response(new Uint8Array(jpegBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(jpegBuffer.byteLength),
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}
