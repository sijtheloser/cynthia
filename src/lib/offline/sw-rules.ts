import type { SerwistPlugin } from 'serwist';

export const HTML_CACHE_NAME = 'saintly-pages-html';
export const RSC_CACHE_NAME = 'saintly-pages-rsc';
export const PORTRAIT_CACHE_NAME = 'saintly-portraits';
export const STATIC_CACHE_NAME = 'saintly-static-assets';

const NEVER_CACHED_PREFIXES = ['/admin', '/account', '/login', '/register', '/forgot-password', '/auth', '/api'] as const;

export function normalizeSwPathname(pathname: string): string {
  if (!pathname) return '/';
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed || '/';
}

/**
 * Paths that must strictly bypass runtime HTTP caching and stay NetworkOnly.
 */
export function isNeverCachedPath(pathname: string): boolean {
  const normalized = normalizeSwPathname(pathname);
  return NEVER_CACHED_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

/**
 * Authenticated reader pages eligible for separate HTML and RSC runtime caches.
 */
export function isReaderCacheablePath(pathname: string): boolean {
  const normalized = normalizeSwPathname(pathname);
  if (isNeverCachedPath(normalized)) {
    return false;
  }

  return (
    normalized === '/' ||
    normalized === '/favourites' ||
    normalized === '/saints' ||
    normalized.startsWith('/saints/') ||
    normalized === '/prayers' ||
    normalized.startsWith('/prayers/')
  );
}

/**
 * Distinguishes Next.js App Router RSC payload requests from document HTML requests.
 */
export function isRscRequest(headers: Pick<Headers, 'get'>, url: URL): boolean {
  return (
    headers.get('RSC') === '1' ||
    headers.get('rsc') === '1' ||
    url.searchParams.has('_rsc')
  );
}

/**
 * Strips ephemeral `_rsc` cache-busting tokens while separating full prefetches and
 * segment prefetches from live RSC navigations so HTML and RSC payloads never collide.
 */
export function normalizeRscCacheKey(url: URL, headers: Pick<Headers, 'get'>): string {
  const normalized = new URL(url.toString());
  normalized.searchParams.delete('_rsc');

  const isPrefetch =
    headers.get('Next-Router-Prefetch') === '1' ||
    headers.get('next-router-prefetch') === '1';
  if (isPrefetch) {
    normalized.searchParams.set('__prefetch', '1');
  }

  const segmentPrefetch =
    headers.get('Next-Router-Segment-Prefetch') ??
    headers.get('next-router-segment-prefetch');
  if (segmentPrefetch) {
    normalized.searchParams.set('__segment', segmentPrefetch);
  }

  return normalized.toString();
}

/**
 * Matches immutable `<uuid>.jpg` saint portraits served from Supabase public storage.
 */
export function isSaintPortraitUrl(url: URL): boolean {
  return (
    url.pathname.includes('/storage/v1/object/public/saint-portraits/') &&
    url.pathname.toLowerCase().endsWith('.jpg')
  );
}

/**
 * Refuses to cache any response lacking `X-Saintly-Auth: authenticated` so HTTP 200
 * Sign-In Gates (`X-Saintly-Auth: gate`), redirects, and errors never poison offline storage.
 */
export const authGuardCachePlugin: SerwistPlugin = {
  cacheWillUpdate: async ({ response }) => {
    if (
      response &&
      response.status === 200 &&
      response.headers.get('X-Saintly-Auth') === 'authenticated'
    ) {
      return response;
    }
    return null;
  },
};

export const rscCacheKeyPlugin: SerwistPlugin = {
  cacheKeyWillBeUsed: async ({ request }) =>
    normalizeRscCacheKey(new URL(request.url), request.headers),
};
