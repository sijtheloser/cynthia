import {
  CacheFirst,
  CacheableResponsePlugin,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  type HTTPMethod,
  type PrecacheEntry,
  type RuntimeCaching,
  type SerwistGlobalConfig,
  type SerwistPlugin,
} from 'serwist';
import {
  HTML_CACHE_NAME,
  PORTRAIT_CACHE_NAME,
  RSC_CACHE_NAME,
  STATIC_CACHE_NAME,
  authGuardCachePlugin,
  isNeverCachedPath,
  isReaderCacheablePath,
  isRscRequest,
  isSaintPortraitUrl,
  rscCacheKeyPlugin,
} from '@/lib/offline/sw-rules';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
  interface Window {
    __SW_MANIFEST?: (PrecacheEntry | string)[] | undefined;
  }
}

const sw = self as unknown as ServiceWorkerGlobalScope;

let cachePurgeGeneration = 0;

const purgeGenerationPlugin: SerwistPlugin = {
  handlerWillStart: async ({ state }) => {
    if (state) {
      state.purgeGeneration = cachePurgeGeneration;
    }
  },
  cacheWillUpdate: async ({ response, state }) => {
    if (!state || state.purgeGeneration !== cachePurgeGeneration) {
      return null;
    }
    return response;
  },
};

const NEVER_CACHED_METHODS: readonly HTTPMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
];

const neverCachedRoutes: RuntimeCaching[] = NEVER_CACHED_METHODS.map((method) => ({
  method,
  matcher: ({ sameOrigin, url }) => sameOrigin && isNeverCachedPath(url.pathname),
  handler: new NetworkOnly(),
}));

const runtimeCaching: RuntimeCaching[] = [
  ...neverCachedRoutes,
  {
    matcher: ({ url }) => isSaintPortraitUrl(url),
    handler: new CacheFirst({
      cacheName: PORTRAIT_CACHE_NAME,
      plugins: [
        new CacheableResponsePlugin({ statuses: [0, 200] }),
        new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 2_592_000 }),
      ],
    }),
  },
  {
    matcher: ({ sameOrigin, url }) =>
      sameOrigin &&
      (url.pathname.startsWith('/_next/static/') ||
        url.pathname.startsWith('/icons/') ||
        /\.(?:woff2?|ttf)$/i.test(url.pathname)),
    handler: new CacheFirst({
      cacheName: STATIC_CACHE_NAME,
      plugins: [
        new CacheableResponsePlugin({ statuses: [200] }),
        new ExpirationPlugin({ maxEntries: 150, maxAgeSeconds: 2_592_000 }),
      ],
    }),
  },
  {
    matcher: ({ sameOrigin, request, url }) =>
      sameOrigin &&
      request.method === 'GET' &&
      isReaderCacheablePath(url.pathname) &&
      isRscRequest(request.headers, url),
    handler: new NetworkFirst({
      cacheName: RSC_CACHE_NAME,
      networkTimeoutSeconds: 4,
      plugins: [
        rscCacheKeyPlugin,
        authGuardCachePlugin,
        purgeGenerationPlugin,
        new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 604_800 }),
      ],
    }),
  },
  {
    matcher: ({ sameOrigin, request, url }) =>
      sameOrigin &&
      request.method === 'GET' &&
      isReaderCacheablePath(url.pathname) &&
      !isRscRequest(request.headers, url) &&
      (request.mode === 'navigate' ||
        request.destination === 'document' ||
        Boolean(request.headers.get('Accept')?.includes('text/html'))),
    handler: new NetworkFirst({
      cacheName: HTML_CACHE_NAME,
      networkTimeoutSeconds: 4,
      plugins: [
        authGuardCachePlugin,
        purgeGenerationPlugin,
        new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 604_800 }),
      ],
    }),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching,
  fallbacks: {
    entries: [
      {
        url: '/offline',
        matcher({ request }) {
          return request.destination === 'document';
        },
      },
    ],
  },
});

sw.addEventListener('message', (event) => {
  if (event.data?.type === 'SAINTLY_PURGE_USER_CACHES') {
    cachePurgeGeneration += 1;
    const port = event.ports?.[0];
    event.waitUntil(
      Promise.all([caches.delete(HTML_CACHE_NAME), caches.delete(RSC_CACHE_NAME)])
        .then(() => {
          port?.postMessage({ ok: true });
        })
        .catch(() => {
          port?.postMessage({ ok: false });
        }),
    );
  }
});

serwist.addEventListeners();
