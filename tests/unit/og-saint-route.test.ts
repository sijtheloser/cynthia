// @vitest-environment node
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicSaintOgPreview } from '@/lib/saints/queries';

const mockRpc = vi.fn();
const mockGetCurrentUser = vi.fn();
const mockCreateServerSupabaseClient = vi.fn(async () => ({
  rpc: mockRpc,
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

vi.mock('@/lib/auth/guards', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

import { GET } from '@/app/api/og/saint/[slug]/route';

const FRANCIS_PREVIEW: PublicSaintOgPreview = {
  slug: 'francis',
  name: 'Saint Francis of Assisi',
  subtitle: 'Deacon, founder of the Friars Minor, and lover of creation',
  feast_month: 10,
  feast_day: 4,
  teaser: 'He embraced poverty and preached peace to all creation.',
  fallback_excerpt: 'Born in Assisi, Francis renounced wealth to rebuild the Church in humility.',
  message_quote: 'Preach the Gospel at all times. When necessary, use words.',
  message_source: 'Franciscan tradition',
  portrait_path: null,
  tint_primary: '#0a2a59',
  tint_secondary: '#1c4478',
};

describe('GET /api/og/saint/[slug]', () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    mockRpc.mockReset();
    mockGetCurrentUser.mockReset();
    mockCreateServerSupabaseClient.mockClear();
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    globalThis.fetch = originalFetch;
  });

  it('returns < 200 KB 1200x630 JPEG for a published saint with a quote', async () => {
    mockRpc.mockResolvedValueOnce({ data: [FRANCIS_PREVIEW], error: null });

    const response = await GET(new Request('http://localhost:3000/api/og/saint/francis'), {
      params: Promise.resolve({ slug: 'francis' }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/jpeg');

    const buffer = Buffer.from(await response.arrayBuffer());
    expect(buffer.byteLength).toBeGreaterThan(0);
    expect(buffer.byteLength).toBeLessThan(200 * 1024);
    expect(response.headers.get('Content-Length')).toBe(String(buffer.byteLength));

    const metadata = await sharp(buffer).metadata();
    expect(metadata.format).toBe('jpeg');
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
  });

  it('renders cleanly using teaser/fallback_excerpt when message_quote is null', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [{ ...FRANCIS_PREVIEW, message_quote: null, message_source: null }],
      error: null,
    });

    const response = await GET(new Request('http://localhost:3000/api/og/saint/francis'), {
      params: Promise.resolve({ slug: 'francis' }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/jpeg');

    const buffer = Buffer.from(await response.arrayBuffer());
    expect(buffer.byteLength).toBeLessThan(200 * 1024);

    const metadata = await sharp(buffer).metadata();
    expect(metadata.format).toBe('jpeg');
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
  });

  it('embeds self-hosted portrait when available and falls back cleanly on fetch failure', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    const samplePortrait = await sharp({
      create: {
        width: 800,
        height: 900,
        channels: 3,
        background: { r: 24, g: 58, b: 108 },
      },
    })
      .jpeg({ quality: 85 })
      .toBuffer();

    globalThis.fetch = vi.fn(async () => {
      return new Response(new Uint8Array(samplePortrait), {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
      });
    }) as typeof fetch;

    const withPortrait: PublicSaintOgPreview = {
      ...FRANCIS_PREVIEW,
      portrait_path: '11111111-1111-4111-8111-111111111111.jpg',
    };

    mockRpc.mockResolvedValueOnce({ data: [withPortrait], error: null });
    const okRes = await GET(new Request('http://localhost:3000/api/og/saint/francis'), {
      params: Promise.resolve({ slug: 'francis' }),
    });
    expect(okRes.status).toBe(200);
    const okBuf = Buffer.from(await okRes.arrayBuffer());
    expect(okBuf.byteLength).toBeLessThan(200 * 1024);
    expect((await sharp(okBuf).metadata()).width).toBe(1200);

    globalThis.fetch = vi.fn(async () => {
      throw new Error('Network error');
    }) as typeof fetch;

    mockRpc.mockResolvedValueOnce({ data: [withPortrait], error: null });
    const fallbackRes = await GET(new Request('http://localhost:3000/api/og/saint/francis'), {
      params: Promise.resolve({ slug: 'francis' }),
    });
    expect(fallbackRes.status).toBe(200);
    const fallbackBuf = Buffer.from(await fallbackRes.arrayBuffer());
    expect(fallbackBuf.byteLength).toBeLessThan(200 * 1024);
    expect((await sharp(fallbackBuf).metadata()).height).toBe(630);
  });

  it('returns 404 for draft or unknown slugs and 400 for invalid format', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null });

    const draftRes = await GET(new Request('http://localhost:3000/api/og/saint/draft-saint'), {
      params: Promise.resolve({ slug: 'draft-saint' }),
    });
    expect(draftRes.status).toBe(404);

    const badSlugRes = await GET(new Request('http://localhost:3000/api/og/saint/Bad_Slug!'), {
      params: Promise.resolve({ slug: 'Bad_Slug!' }),
    });
    expect(badSlugRes.status).toBe(404);

    const badFormatRes = await GET(
      new Request('http://localhost:3000/api/og/saint/francis?format=svg'),
      {
        params: Promise.resolve({ slug: 'francis' }),
      },
    );
    expect(badFormatRes.status).toBe(400);
  });

  it('gates ?format=card with 401 unauthenticated, 404 without quote, and 1080x1350 PNG when authenticated', async () => {
    mockGetCurrentUser.mockResolvedValueOnce({
      supabase: { rpc: mockRpc },
      user: null,
    });

    const unauthRes = await GET(
      new Request('http://localhost:3000/api/og/saint/francis?format=card'),
      { params: Promise.resolve({ slug: 'francis' }) },
    );
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.headers.get('Cache-Control')).toBe('private, no-store');

    mockGetCurrentUser.mockResolvedValueOnce({
      supabase: { rpc: mockRpc },
      user: { id: 'user-123' },
    });
    mockRpc.mockResolvedValueOnce({
      data: [{ ...FRANCIS_PREVIEW, message_quote: null }],
      error: null,
    });

    const noQuoteRes = await GET(
      new Request('http://localhost:3000/api/og/saint/francis?format=card'),
      { params: Promise.resolve({ slug: 'francis' }) },
    );
    expect(noQuoteRes.status).toBe(404);

    mockGetCurrentUser.mockResolvedValueOnce({
      supabase: { rpc: mockRpc },
      user: { id: 'user-123' },
    });
    mockRpc.mockResolvedValueOnce({
      data: [FRANCIS_PREVIEW],
      error: null,
    });

    const cardRes = await GET(
      new Request('http://localhost:3000/api/og/saint/francis?format=card'),
      { params: Promise.resolve({ slug: 'francis' }) },
    );
    expect(cardRes.status).toBe(200);
    expect(cardRes.headers.get('Content-Type')).toBe('image/png');
    expect(cardRes.headers.get('Cache-Control')).toBe('private, no-store');
    expect(cardRes.headers.get('Content-Disposition')).toContain('francis-quote-card.png');

    const cardBuffer = Buffer.from(await cardRes.arrayBuffer());
    const cardMeta = await sharp(cardBuffer).metadata();
    expect(cardMeta.format).toBe('png');
    expect(cardMeta.width).toBe(1080);
    expect(cardMeta.height).toBe(1350);
  });
});
