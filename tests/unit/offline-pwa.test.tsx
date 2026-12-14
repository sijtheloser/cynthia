import '@testing-library/jest-dom/vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '@/app/manifest';
import { FavouriteButton } from '@/components/reader/FavouriteButton';
import { NovenaTracker } from '@/components/reader/NovenaTracker';
import { OfflineFallbackClient } from '@/components/reader/OfflineFallbackClient';
import {
  FIRST_SYNC_IDLE_TIMEOUT_MS,
  OFFLINE_PACK_SYNC_COOLDOWN_MS,
  OfflineSyncProvider,
} from '@/components/reader/OfflineSyncProvider';
import { SaintDetailView } from '@/components/reader/SaintDetailView';
import {
  enqueueOfflineMutation,
  listQueuedMutations,
  readOfflinePack,
  removeQueuedMutation,
  saveOfflinePack,
  updateOfflinePackSyncMeta,
  type OfflinePackPayload,
} from '@/lib/offline/idb';
import { resolveLocalCalendarParts, selectSaintOfTheDay } from '@/lib/saints/rotation';
import { ACTIVE_USER_STORAGE_KEY, getReaderStepStorageKey, purgeClientSessionData } from '@/lib/offline/purge';
import {
  HTML_CACHE_NAME,
  RSC_CACHE_NAME,
  authGuardCachePlugin,
  isNeverCachedPath,
  isReaderCacheablePath,
  isRscRequest,
  isSaintPortraitUrl,
  normalizeRscCacheKey,
  rscCacheKeyPlugin,
} from '@/lib/offline/sw-rules';
import type { SaintDetailData } from '@/lib/saints/queries';

const mockRouterRefresh = vi.fn();
const mockToggleFavouriteAction = vi.fn();
const mockToggleSaintFavouriteAction = vi.fn();
const mockToggleNovenaDayAction = vi.fn();
const mockSaveNovenaIntentionAction = vi.fn();
const mockResetNovenaDaysAction = vi.fn();
const mockRemoveNovenaAction = vi.fn();
const mockToggleStandaloneNovenaDayAction = vi.fn();
const mockSaveStandaloneNovenaIntentionAction = vi.fn();
const mockResetStandaloneNovenaDaysAction = vi.fn();
const mockRemoveStandaloneNovenaAction = vi.fn();
const mockUpdateNovenaReaderStepAction = vi.fn();
const mockRevalidatePath = vi.fn();
const mockGetCurrentUser = vi.fn();
const mockRequireUser = vi.fn();

type AuthStateChangeCallback = (event: string, session: { user: { id: string } } | null) => void;
let authChangeCallbacks: AuthStateChangeCallback[] = [];

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRouterRefresh,
    replace: vi.fn(),
  }),
  redirect: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('@/lib/auth/guards', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
  requireUser: () => mockRequireUser(),
}));

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      onAuthStateChange: (cb: AuthStateChangeCallback) => {
        authChangeCallbacks.push(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authChangeCallbacks = authChangeCallbacks.filter((item) => item !== cb);
              },
            },
          },
        };
      },
    },
  }),
}));

vi.mock('@/lib/saints/user-actions', () => ({
  toggleFavouriteAction: (...args: unknown[]) => mockToggleFavouriteAction(...args),
  toggleNovenaDayAction: (...args: unknown[]) => mockToggleNovenaDayAction(...args),
  saveNovenaIntentionAction: (...args: unknown[]) => mockSaveNovenaIntentionAction(...args),
  resetNovenaDaysAction: (...args: unknown[]) => mockResetNovenaDaysAction(...args),
  removeNovenaAction: (...args: unknown[]) => mockRemoveNovenaAction(...args),
  toggleStandaloneNovenaDayAction: (...args: unknown[]) =>
    mockToggleStandaloneNovenaDayAction(...args),
  saveStandaloneNovenaIntentionAction: (...args: unknown[]) =>
    mockSaveStandaloneNovenaIntentionAction(...args),
  resetStandaloneNovenaDaysAction: (...args: unknown[]) =>
    mockResetStandaloneNovenaDaysAction(...args),
  removeStandaloneNovenaAction: (...args: unknown[]) => mockRemoveStandaloneNovenaAction(...args),
  updateNovenaReaderStepAction: (...args: unknown[]) => mockUpdateNovenaReaderStepAction(...args),
}));

vi.mock('@/app/(reader)/saints/actions', () => ({
  toggleSaintFavouriteAction: (...args: unknown[]) => mockToggleSaintFavouriteAction(...args),
}));

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SAINT_ID = '11111111-1111-4111-8111-111111111111';
const STANDALONE_NOVENA_ID = '22222222-2222-4222-8222-222222222222';

interface MockStoreSchema {
  keyPath?: string;
  data: Map<string, unknown>;
}

interface MockDatabaseSchema {
  version: number;
  stores: Map<string, MockStoreSchema>;
}

function createInMemoryIndexedDb() {
  const databases = new Map<string, MockDatabaseSchema>();
  let openConnections = 0;

  const factory = {
    getOpenConnectionCount: () => openConnections,
    open(name: string, version = 1) {
      const request: {
        result: unknown;
        error: Error | null;
        onupgradeneeded: ((event: Event) => void) | null;
        onsuccess: ((event: Event) => void) | null;
        onerror: ((event: Event) => void) | null;
        onblocked: ((event: Event) => void) | null;
      } = {
        result: undefined,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      queueMicrotask(() => {
        let dbEntry = databases.get(name);
        const needsUpgrade = !dbEntry || dbEntry.version < version;
        if (!dbEntry) {
          dbEntry = { version, stores: new Map() };
          databases.set(name, dbEntry);
        } else if (dbEntry.version < version) {
          dbEntry.version = version;
        }

        const currentDb = dbEntry;
        openConnections += 1;
        let closed = false;

        const dbHandle = {
          onversionchange: null as (() => void) | null,
          objectStoreNames: {
            contains: (storeName: string) => currentDb.stores.has(storeName),
          },
          createObjectStore: (storeName: string, options?: { keyPath?: string }) => {
            if (!currentDb.stores.has(storeName)) {
              currentDb.stores.set(storeName, {
                keyPath: options?.keyPath,
                data: new Map(),
              });
            }
            return {};
          },
          close: () => {
            if (!closed) {
              closed = true;
              openConnections = Math.max(0, openConnections - 1);
            }
          },
          transaction: (storeNames: string | string[]) => {
            const names = Array.isArray(storeNames) ? storeNames : [storeNames];
            let pendingOps = 0;
            let completed = false;

            const tx: {
              oncomplete: (() => void) | null;
              onerror: (() => void) | null;
              onabort: (() => void) | null;
              error: Error | null;
              objectStore: (storeName: string) => unknown;
            } = {
              oncomplete: null,
              onerror: null,
              onabort: null,
              error: null,
              objectStore: (storeName: string) => {
                if (!names.includes(storeName)) {
                  throw new Error(`Store ${storeName} not in transaction`);
                }
                const store = currentDb.stores.get(storeName);
                if (!store) {
                  throw new Error(`Missing object store ${storeName}`);
                }

                const scheduleFinish = () => {
                  queueMicrotask(() => {
                    if (pendingOps === 0 && !completed) {
                      completed = true;
                      tx.oncomplete?.();
                    }
                  });
                };

                const runOp = <T,>(fn: () => T) => {
                  pendingOps += 1;
                  const opReq: {
                    result: T | undefined;
                    onsuccess: ((event: Event) => void) | null;
                    onerror: ((event: Event) => void) | null;
                  } = {
                    result: undefined,
                    onsuccess: null,
                    onerror: null,
                  };

                  queueMicrotask(() => {
                    opReq.result = fn();
                    opReq.onsuccess?.(new Event('success'));
                    pendingOps -= 1;
                    if (pendingOps === 0) {
                      scheduleFinish();
                    }
                  });

                  return opReq;
                };

                return {
                  get: (key: string) => runOp(() => store.data.get(key)),
                  getAll: () => runOp(() => Array.from(store.data.values())),
                  put: (value: unknown, explicitKey?: string) =>
                    runOp(() => {
                      const key =
                        explicitKey ??
                        (store.keyPath
                          ? String((value as Record<string, unknown>)[store.keyPath])
                          : '');
                      store.data.set(key, structuredClone(value));
                      return key;
                    }),
                  delete: (key: string) =>
                    runOp(() => {
                      store.data.delete(String(key));
                      return undefined;
                    }),
                  clear: () =>
                    runOp(() => {
                      store.data.clear();
                      return undefined;
                    }),
                };
              },
            };

            queueMicrotask(() => {
              if (pendingOps === 0 && !completed) {
                completed = true;
                tx.oncomplete?.();
              }
            });

            return tx;
          },
        };

        request.result = dbHandle;
        if (needsUpgrade) {
          request.onupgradeneeded?.(new Event('upgradeneeded'));
        }
        request.onsuccess?.(new Event('success'));
      });

      return request;
    },
    deleteDatabase(name: string) {
      const request: {
        onsuccess: ((event: Event) => void) | null;
        onerror: ((event: Event) => void) | null;
        onblocked: ((event: Event) => void) | null;
      } = {
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };
      queueMicrotask(() => {
        databases.delete(name);
        request.onsuccess?.(new Event('success'));
      });
      return request;
    },
  };

  return factory;
}

function createStorageMock(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    api: {
      get length() {
        return store.size;
      },
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    },
  };
}

function createPackFixture(userId = USER_A): OfflinePackPayload {
  return {
    version: 1,
    userId,
    syncedAt: '2026-03-19T08:00:00Z',
    saints: [
      {
        id: SAINT_ID,
        slug: 'joseph',
        name: 'Saint Joseph',
        subtitle: 'Husband of the Blessed Virgin Mary',
        feast_month: 3,
        feast_day: 19,
        rank: 'Solemnity',
        lived: '1st century',
        patron_of: ['Families', 'Workers'],
        honours: 'Patron of the Universal Church',
        teaser: 'Silent guardian of Nazareth.',
        background: 'Joseph was a faithful carpenter in Nazareth.',
        life: ['He protected the Holy Family with quiet courage.'],
        message_quote: 'Be still and trust God in daily labour.',
        message_source: 'Christian tradition',
        message_text: 'Ordinary faithfulness becomes prayer.',
        portrait_path: 'joseph-111.jpg',
        portrait_alt: 'Portrait of Saint Joseph',
        portrait_credit: 'Public domain archive',
        portrait_pos_x: 50,
        portrait_pos_y: 20,
        tint_primary: '#0a2a59',
        tint_secondary: '#1c4478',
        source_url: 'https://www.vatican.va/example',
      },
    ],
    dailyPrayers: [
      {
        id: 'dp-1',
        slug: 'angelus',
        title: 'The Angelus',
        category: 'devotion',
        kind: 'Catholic Devotion',
        note: 'Traditionally prayed at noon.',
        text: [
          'The Angel of the Lord declared unto Mary.',
          '(Hail Mary)',
          'Pray for us, O holy Mother of God.',
        ],
        sort_order: 1,
      },
    ],
    saintPrayers: [
      {
        id: 'sp-1',
        saint_id: SAINT_ID,
        slug: 'prayer-to-joseph',
        title: 'Prayer to Saint Joseph',
        kind: 'Traditional',
        note: null,
        text: ['O Saint Joseph, watch over our home.', '(Pause in silence.)'],
        sort_order: 1,
      },
    ],
    saintNovenas: [
      {
        id: 'sn-1',
        saint_id: SAINT_ID,
        title: 'Novena to Saint Joseph',
        when_prayed: 'March 10–18',
        opening: ['Saint Joseph, guardian of Jesus.', '(Mention your intention.)'],
        closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
        invocation: 'Saint Joseph, pray for us.',
        days: Array.from({ length: 9 }, (_, index) => ({
          theme: `Day ${index + 1} Theme`,
          text: `Reflection for day ${index + 1}.`,
        })),
      },
    ],
    standaloneNovenas: [
      {
        id: STANDALONE_NOVENA_ID,
        slug: 'sacred-heart',
        title: 'Novena to the Sacred Heart of Jesus',
        subtitle: 'Devotion to the Heart of Christ',
        when_prayed: 'Any nine days.',
        opening: ['O most holy Heart of Jesus, fountain of every blessing.'],
        closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
        invocation: 'Sacred Heart of Jesus, have mercy on us.',
        days: Array.from({ length: 9 }, (_, index) => ({
          theme: `Sacred Heart Day ${index + 1}`,
          text: `Reflection for Sacred Heart day ${index + 1}.`,
        })),
        sort_order: 1,
      },
    ],
    favouriteSaintIds: [],
    novenaProgress: [
      {
        saint_id: SAINT_ID,
        completed_days: Array.from({ length: 9 }, () => false),
        intention: 'Private family intention',
        completed_at: null,
        updated_at: '2026-03-19T08:00:00Z',
      },
    ],
    standaloneNovenaProgress: [
      {
        novena_id: STANDALONE_NOVENA_ID,
        completed_days: [true, false, false, false, false, false, false, false, false],
        intention: 'For peace in the home',
        completed_at: null,
        updated_at: '2026-03-19T08:30:00Z',
      },
    ],
  };
}

function createSaintDetailFixture(isFavourite = false): SaintDetailData {
  const saint = createPackFixture().saints[0];
  return {
    saint,
    prayers: [
      {
        id: 'sp-1',
        slug: 'prayer-to-joseph',
        title: 'Prayer to Saint Joseph',
        kind: 'Traditional',
        note: null,
        sort_order: 1,
      },
    ],
    novena: {
      id: 'sn-1',
      title: 'Novena to Saint Joseph',
      when_prayed: 'March 10–18',
    },
    isFavourite,
    completedDays: Array.from({ length: 9 }, () => false),
    commonPrayers: [],
  };
}

function setNavigatorOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

describe('PWA Manifest & Marian Icons', () => {
  it('returns the SAINTLY manifest and verifies generated Marian PNG icons via sharp', async () => {
    const data = manifest();
    expect(data).toMatchObject({
      name: 'SAINTLY',
      short_name: 'SAINTLY',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      theme_color: '#0a2a59',
      background_color: '#f5f8fc',
    });
    expect(data.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: '/icons/icon-192.png', sizes: '192x192', purpose: 'any' }),
        expect.objectContaining({ src: '/icons/icon-512.png', sizes: '512x512', purpose: 'any' }),
        expect.objectContaining({ src: '/icons/icon-maskable-512.png', sizes: '512x512', purpose: 'maskable' }),
        expect.objectContaining({ src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml' }),
      ]),
    );

    const iconsDir = path.join(process.cwd(), 'public', 'icons');
    const svg = await fs.readFile(path.join(iconsDir, 'icon.svg'), 'utf8');
    expect(svg).toContain('#0a2a59');
    expect(svg).toContain('#d6a644');
    expect(svg).toContain('#f5f8fc');

    const icon192 = await sharp(path.join(iconsDir, 'icon-192.png')).metadata();
    const icon512 = await sharp(path.join(iconsDir, 'icon-512.png')).metadata();
    const maskable512 = await sharp(path.join(iconsDir, 'icon-maskable-512.png')).metadata();
    const apple180 = await sharp(path.join(iconsDir, 'apple-touch-icon.png')).metadata();

    expect([icon192.width, icon192.height]).toEqual([192, 192]);
    expect([icon512.width, icon512.height]).toEqual([512, 512]);
    expect([maskable512.width, maskable512.height, maskable512.channels]).toEqual([512, 512, 3]);
    expect([apple180.width, apple180.height, apple180.channels]).toEqual([180, 180, 3]);
  });
});

describe('Service Worker Cache Rules & Auth Guard', () => {
  it('enforces NetworkOnly paths, reader cacheable paths, RSC key separation, and portrait matching', async () => {
    expect(isNeverCachedPath('/admin')).toBe(true);
    expect(isNeverCachedPath('/admin/saints/123')).toBe(true);
    expect(isNeverCachedPath('/account/')).toBe(true);
    expect(isNeverCachedPath('/login')).toBe(true);
    expect(isNeverCachedPath('/register')).toBe(true);
    expect(isNeverCachedPath('/register/verify')).toBe(true);
    expect(isNeverCachedPath('/forgot-password')).toBe(true);
    expect(isNeverCachedPath('/forgot-password/reset')).toBe(true);
    expect(isNeverCachedPath('/auth/callback')).toBe(true);
    expect(isNeverCachedPath('/api/offline-pack')).toBe(true);
    expect(isNeverCachedPath('/saints/joseph')).toBe(false);

    expect(isReaderCacheablePath('/')).toBe(true);
    expect(isReaderCacheablePath('/saints')).toBe(true);
    expect(isReaderCacheablePath('/saints/joseph/novena')).toBe(true);
    expect(isReaderCacheablePath('/prayers/angelus')).toBe(true);
    expect(isReaderCacheablePath('/favourites')).toBe(true);
    expect(isReaderCacheablePath('/admin')).toBe(false);
    expect(isReaderCacheablePath('/account')).toBe(false);
    expect(isReaderCacheablePath('/login')).toBe(false);
    expect(isReaderCacheablePath('/register')).toBe(false);
    expect(isReaderCacheablePath('/forgot-password')).toBe(false);
    expect(isReaderCacheablePath('/offline')).toBe(false);

    expect(HTML_CACHE_NAME).toBe('saintly-pages-html');
    expect(RSC_CACHE_NAME).toBe('saintly-pages-rsc');

    expect(
      isRscRequest(new Headers({ RSC: '1' }), new URL('https://saintly.app/saints/joseph')),
    ).toBe(true);
    expect(
      isRscRequest(new Headers(), new URL('https://saintly.app/saints/joseph?_rsc=abc123')),
    ).toBe(true);
    expect(
      isRscRequest(new Headers({ Accept: 'text/html' }), new URL('https://saintly.app/saints/joseph')),
    ).toBe(false);

    const liveKey1 = normalizeRscCacheKey(
      new URL('https://saintly.app/saints/joseph?_rsc=token1'),
      new Headers({ RSC: '1' }),
    );
    const liveKey2 = normalizeRscCacheKey(
      new URL('https://saintly.app/saints/joseph?_rsc=token2'),
      new Headers({ RSC: '1' }),
    );
    const prefetchKey = normalizeRscCacheKey(
      new URL('https://saintly.app/saints/joseph?_rsc=token3'),
      new Headers({ RSC: '1', 'Next-Router-Prefetch': '1' }),
    );
    const segmentKey = normalizeRscCacheKey(
      new URL('https://saintly.app/saints/joseph?_rsc=token4'),
      new Headers({ RSC: '1', 'Next-Router-Segment-Prefetch': '/_tree' }),
    );

    expect(liveKey1).toBe('https://saintly.app/saints/joseph');
    expect(liveKey2).toBe(liveKey1);
    expect(prefetchKey).not.toBe(liveKey1);
    expect(prefetchKey).toContain('__prefetch=1');
    expect(segmentKey).toContain('__segment=%2F_tree');

    const pluginKey = await rscCacheKeyPlugin.cacheKeyWillBeUsed?.({
      mode: 'read',
      request: new Request('https://saintly.app/saints/joseph?_rsc=xyz', {
        headers: { RSC: '1', 'Next-Router-Prefetch': '1' },
      }),
      event: new Event('fetch') as unknown as ExtendableEvent,
    });
    expect(pluginKey).toBe('https://saintly.app/saints/joseph?__prefetch=1');

    expect(
      isSaintPortraitUrl(
        new URL('https://abc.supabase.co/storage/v1/object/public/saint-portraits/123.jpg'),
      ),
    ).toBe(true);
    expect(
      isSaintPortraitUrl(
        new URL('https://abc.supabase.co/storage/v1/object/public/saint-portraits/123.png'),
      ),
    ).toBe(false);
    expect(isSaintPortraitUrl(new URL('https://saintly.app/saints/joseph'))).toBe(false);
  });

  it('authGuardCachePlugin caches strictly 200 responses with X-Saintly-Auth: authenticated', async () => {
    const req = new Request('https://saintly.app/saints/joseph');
    const evt = new Event('fetch') as unknown as ExtendableEvent;

    const okAuth = new Response('<html>Saint</html>', {
      status: 200,
      headers: { 'X-Saintly-Auth': 'authenticated' },
    });
    const gateResp = new Response('<html>Sign in</html>', {
      status: 200,
      headers: { 'X-Saintly-Auth': 'gate', 'Cache-Control': 'private, no-store' },
    });
    const missingHeader = new Response('<html>Unknown</html>', { status: 200 });
    const unauth401 = new Response('Unauthorized', {
      status: 401,
      headers: { 'X-Saintly-Auth': 'authenticated' },
    });
    const server500 = new Response('Error', {
      status: 500,
      headers: { 'X-Saintly-Auth': 'authenticated' },
    });

    expect(
      await authGuardCachePlugin.cacheWillUpdate?.({ request: req, response: okAuth, event: evt }),
    ).toBe(okAuth);
    expect(
      await authGuardCachePlugin.cacheWillUpdate?.({ request: req, response: gateResp, event: evt }),
    ).toBeNull();
    expect(
      await authGuardCachePlugin.cacheWillUpdate?.({
        request: req,
        response: missingHeader,
        event: evt,
      }),
    ).toBeNull();
    expect(
      await authGuardCachePlugin.cacheWillUpdate?.({ request: req, response: unauth401, event: evt }),
    ).toBeNull();
    expect(
      await authGuardCachePlugin.cacheWillUpdate?.({ request: req, response: server500, event: evt }),
    ).toBeNull();
  });
});

describe('GET /api/offline-pack', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset();
  });

  it('returns 401 X-Saintly-Auth: gate when unauthenticated without leaking catalog rows', async () => {
    const fromSpy = vi.fn();
    mockGetCurrentUser.mockResolvedValue({
      supabase: { from: fromSpy },
      user: null,
    });

    const { GET } = await import('@/app/api/offline-pack/route');
    const response = await GET(new Request('https://saintly.app/api/offline-pack'));
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(response.headers.get('X-Saintly-Auth')).toBe('gate');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(body).toEqual({ error: 'Authentication required.' });
    expect(fromSpy).not.toHaveBeenCalled();
  });

  it('returns 200 X-Saintly-Auth: authenticated with published saints, prayers, novenas, and user state', async () => {
    const pack = createPackFixture();
    const eqCalls: Array<[string, string, unknown]> = [];

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'saints') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn((col: string, val: unknown) => {
                eqCalls.push([table, col, val]);
                return {
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      order: vi.fn().mockResolvedValue({ data: pack.saints, error: null }),
                    }),
                  }),
                };
              }),
            }),
          };
        }
        if (table === 'daily_prayers') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn((col: string, val: unknown) => {
                eqCalls.push([table, col, val]);
                return {
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({ data: pack.dailyPrayers, error: null }),
                  }),
                };
              }),
            }),
          };
        }
        if (table === 'saint_prayers') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn((col: string, val: unknown) => {
                eqCalls.push([table, col, val]);
                return {
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      order: vi.fn().mockReturnValue({
                        range: vi.fn((from: number, to: number) =>
                          Promise.resolve({
                            data: pack.saintPrayers.slice(from, to + 1),
                            error: null,
                          }),
                        ),
                      }),
                    }),
                  }),
                };
              }),
            }),
          };
        }
        if (table === 'saint_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn((col: string, val: unknown) => {
                eqCalls.push([table, col, val]);
                return Promise.resolve({ data: pack.saintNovenas, error: null });
              }),
            }),
          };
        }
        if (table === 'standalone_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn((col: string, val: unknown) => {
                eqCalls.push([table, col, val]);
                return {
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({ data: pack.standaloneNovenas, error: null }),
                  }),
                };
              }),
            }),
          };
        }
        if (table === 'user_favourites') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn(() => ({
                eq: vi.fn((col: string, val: unknown) => {
                  eqCalls.push([table, col, val]);
                  return Promise.resolve({ data: [{ saint_id: SAINT_ID }], error: null });
                }),
              })),
            }),
          };
        }
        if (table === 'user_novena_progress') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn(() => ({
                eq: vi.fn((col: string, val: unknown) => {
                  eqCalls.push([table, col, val]);
                  return Promise.resolve({ data: pack.novenaProgress, error: null });
                }),
              })),
            }),
          };
        }
        if (table === 'user_standalone_novena_progress') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn(() => ({
                eq: vi.fn((col: string, val: unknown) => {
                  eqCalls.push([table, col, val]);
                  return Promise.resolve({ data: pack.standaloneNovenaProgress, error: null });
                }),
              })),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    };

    mockGetCurrentUser.mockResolvedValue({
      supabase: mockSupabase,
      user: { id: USER_A },
    });

    const { GET } = await import('@/app/api/offline-pack/route');
    const response = await GET(new Request('https://saintly.app/api/offline-pack'));
    const body = (await response.json()) as OfflinePackPayload;

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Saintly-Auth')).toBe('authenticated');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(body.version).toBe(1);
    expect(body.userId).toBe(USER_A);
    expect(body.saints).toHaveLength(1);
    expect(body.dailyPrayers).toHaveLength(1);
    expect(body.saintPrayers).toHaveLength(1);
    expect(body.saintNovenas).toHaveLength(1);
    expect(body.standaloneNovenas).toHaveLength(1);
    expect(body.favouriteSaintIds).toEqual([SAINT_ID]);
    expect(body.novenaProgress).toHaveLength(1);
    expect(body.standaloneNovenaProgress).toHaveLength(1);
    expect(eqCalls).toContainEqual(['saints', 'status', 'published']);
    expect(eqCalls).toContainEqual(['daily_prayers', 'status', 'published']);
    expect(eqCalls).toContainEqual(['saint_prayers', 'saints.status', 'published']);
    expect(eqCalls).toContainEqual(['saint_novenas', 'saints.status', 'published']);
    expect(eqCalls).toContainEqual(['standalone_novenas', 'status', 'published']);
    expect(eqCalls).toContainEqual(['user_favourites', 'saints.status', 'published']);
    expect(eqCalls).toContainEqual(['user_novena_progress', 'saint_novenas.saints.status', 'published']);
    expect(eqCalls).toContainEqual([
      'user_standalone_novena_progress',
      'standalone_novenas.status',
      'published',
    ]);
  });

  it('paginates saint_prayers in 1,000-row batches so catalogs past 1,000 prayers never truncate', async () => {
    const pack = createPackFixture();
    const totalSaintPrayers = 1005;
    const manySaintPrayers = Array.from({ length: totalSaintPrayers }, (_, index) => ({
      id: `sp-${index + 1}`,
      saint_id: SAINT_ID,
      slug: `prayer-${index + 1}`,
      title: `Prayer ${index + 1}`,
      kind: 'Traditional',
      note: null,
      text: [`Line ${index + 1}`],
      sort_order: index,
    }));
    const rangeCalls: Array<[number, number]> = [];

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'saints') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({ data: pack.saints, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'daily_prayers' || table === 'standalone_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === 'saint_prayers') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      range: vi.fn((from: number, to: number) => {
                        rangeCalls.push([from, to]);
                        return Promise.resolve({
                          data: manySaintPrayers.slice(from, to + 1),
                          error: null,
                        });
                      }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'saint_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      }),
    };

    mockGetCurrentUser.mockResolvedValue({
      supabase: mockSupabase,
      user: { id: USER_A },
    });

    const { GET } = await import('@/app/api/offline-pack/route');
    const response = await GET(new Request('https://saintly.app/api/offline-pack'));
    const body = (await response.json()) as OfflinePackPayload;

    expect(response.status).toBe(200);
    expect(rangeCalls).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    expect(body.saintPrayers).toHaveLength(totalSaintPrayers);
  });

  it('emits deterministic ETag, returns 304 without querying catalog tables on If-None-Match match, and changes ETag on catalog or user-state updates', async () => {
    const pack = createPackFixture();
    let catalogVersionRow = {
      saints_count: 1,
      saints_max_updated_at: '2026-03-19T08:00:00Z',
      daily_prayers_count: 1,
      daily_prayers_max_updated_at: '2026-03-19T08:00:00Z',
      saint_prayers_count: 1,
      saint_prayers_max_updated_at: '2026-03-19T08:00:00Z',
      saint_novenas_count: 1,
      saint_novenas_max_updated_at: '2026-03-19T08:00:00Z',
      standalone_novenas_count: 1,
      standalone_novenas_max_updated_at: '2026-03-19T08:00:00Z',
      latest_updated_at: '2026-03-19T08:00:00Z',
    };
    let favRows = [{ saint_id: SAINT_ID }];
    let novenaProgressRows = pack.novenaProgress;
    let standaloneProgressRows = pack.standaloneNovenaProgress;
    const queriedTables: string[] = [];

    const mockSupabase = {
      rpc: vi.fn(async (fnName: string) => {
        expect(fnName).toBe('get_catalog_version');
        return { data: [catalogVersionRow], error: null };
      }),
      from: vi.fn((table: string) => {
        queriedTables.push(table);
        if (table === 'saints') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({ data: pack.saints, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'daily_prayers') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: pack.dailyPrayers, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === 'saint_prayers') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      range: vi.fn().mockResolvedValue({ data: pack.saintPrayers, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'saint_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: pack.saintNovenas, error: null }),
            }),
          };
        }
        if (table === 'standalone_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: pack.standaloneNovenas, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === 'user_favourites') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ data: favRows, error: null }),
              }),
            }),
          };
        }
        if (table === 'user_novena_progress') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ data: novenaProgressRows, error: null }),
              }),
            }),
          };
        }
        if (table === 'user_standalone_novena_progress') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ data: standaloneProgressRows, error: null }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    };

    mockGetCurrentUser.mockResolvedValue({
      supabase: mockSupabase,
      user: { id: USER_A },
    });

    const { GET } = await import('@/app/api/offline-pack/route');
    const firstResponse = await GET(new Request('https://saintly.app/api/offline-pack'));
    expect(firstResponse.status).toBe(200);
    const etag = firstResponse.headers.get('ETag');
    expect(etag).toMatch(/^"[a-f0-9]+"$/);
    expect(firstResponse.headers.get('Vary')).toBe('Cookie');

    // Strong match -> 304 without querying heavy catalog tables
    queriedTables.length = 0;
    const hitResponse = await GET(
      new Request('https://saintly.app/api/offline-pack', {
        headers: { 'If-None-Match': etag ?? '' },
      }),
    );
    expect(hitResponse.status).toBe(304);
    expect(hitResponse.headers.get('ETag')).toBe(etag);
    expect(hitResponse.headers.get('X-Saintly-Auth')).toBe('authenticated');
    expect(hitResponse.headers.get('Vary')).toBe('Cookie');
    expect(queriedTables).not.toContain('saints');
    expect(queriedTables).not.toContain('daily_prayers');
    expect(queriedTables).not.toContain('saint_prayers');
    expect(queriedTables).not.toContain('saint_novenas');
    expect(queriedTables).not.toContain('standalone_novenas');

    // Weak + comma-separated If-None-Match also returns 304
    const weakHit = await GET(
      new Request('https://saintly.app/api/offline-pack', {
        headers: { 'If-None-Match': `"stale-tag", W/${etag}` },
      }),
    );
    expect(weakHit.status).toBe(304);

    // Wildcard If-None-Match returns 304
    const wildcardHit = await GET(
      new Request('https://saintly.app/api/offline-pack', {
        headers: { 'If-None-Match': '*' },
      }),
    );
    expect(wildcardHit.status).toBe(304);

    // Catalog version update changes ETag and misses -> 200
    catalogVersionRow = {
      ...catalogVersionRow,
      saints_max_updated_at: '2026-03-20T09:00:00Z',
      latest_updated_at: '2026-03-20T09:00:00Z',
    };
    const catalogChangedResp = await GET(
      new Request('https://saintly.app/api/offline-pack', {
        headers: { 'If-None-Match': etag ?? '' },
      }),
    );
    expect(catalogChangedResp.status).toBe(200);
    const etagAfterCatalog = catalogChangedResp.headers.get('ETag');
    expect(etagAfterCatalog).not.toBe(etag);

    // Favourites change updates ETag
    favRows = [];
    const favChangedResp = await GET(
      new Request('https://saintly.app/api/offline-pack', {
        headers: { 'If-None-Match': etagAfterCatalog ?? '' },
      }),
    );
    expect(favChangedResp.status).toBe(200);
    const etagAfterFav = favChangedResp.headers.get('ETag');
    expect(etagAfterFav).not.toBe(etagAfterCatalog);

    // Progress updated_at change updates ETag
    novenaProgressRows = [
      {
        ...pack.novenaProgress[0],
        updated_at: '2026-03-20T12:00:00Z',
      },
    ];
    standaloneProgressRows = [
      {
        ...pack.standaloneNovenaProgress[0],
        updated_at: '2026-03-20T12:05:00Z',
      },
    ];
    const progressChangedResp = await GET(
      new Request('https://saintly.app/api/offline-pack', {
        headers: { 'If-None-Match': etagAfterFav ?? '' },
      }),
    );
    expect(progressChangedResp.status).toBe(200);
    expect(progressChangedResp.headers.get('ETag')).not.toBe(etagAfterFav);
  });

  it('falls back cleanly to 200 with ETag if get_catalog_version RPC fails', async () => {
    const pack = createPackFixture();
    const mockSupabase = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: '42883' } }),
      from: vi.fn((table: string) => {
        if (table === 'saints') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({ data: pack.saints, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'daily_prayers' || table === 'standalone_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === 'saint_prayers') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      range: vi.fn().mockResolvedValue({ data: [], error: null }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'saint_novenas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      }),
    };

    mockGetCurrentUser.mockResolvedValue({
      supabase: mockSupabase,
      user: { id: USER_A },
    });

    const { GET } = await import('@/app/api/offline-pack/route');
    const response = await GET(
      new Request('https://saintly.app/api/offline-pack', {
        headers: { 'If-None-Match': '"anything"' },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('ETag')).toMatch(/^"[a-f0-9]+"$/);
  });
});

describe('IndexedDB Offline Pack, Coalescing Queue, Sync & Purge', () => {
  let idbFactory: ReturnType<typeof createInMemoryIndexedDb>;
  let storageMock: ReturnType<typeof createStorageMock>;
  let cacheDeleteSpy: ReturnType<typeof vi.fn>;
  let swPostMessageSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    authChangeCallbacks = [];
    idbFactory = createInMemoryIndexedDb();
    storageMock = createStorageMock();
    const cacheNames = new Set([
      'saintly-pages-html',
      'saintly-pages-rsc',
      'serwist-precache-v1',
    ]);
    cacheDeleteSpy = vi.fn(async (name: string) => cacheNames.delete(name));
    swPostMessageSpy = vi.fn();

    vi.stubGlobal('indexedDB', idbFactory);
    vi.stubGlobal('localStorage', storageMock.api);
    vi.stubGlobal('caches', {
      keys: vi.fn(async () => Array.from(cacheNames)),
      delete: cacheDeleteSpy,
    });
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn().mockResolvedValue(undefined),
        controller: { postMessage: swPostMessageSpy },
      },
    });
    setNavigatorOnline(true);

    mockRouterRefresh.mockReset();
    mockToggleFavouriteAction.mockReset().mockResolvedValue({ ok: true, saved: true });
    mockToggleSaintFavouriteAction.mockReset().mockResolvedValue({ ok: true, saved: true });
    mockToggleNovenaDayAction.mockReset().mockResolvedValue({
      ok: true,
      completedDays: [true, false, false, false, false, false, false, false, false],
    });
    mockSaveNovenaIntentionAction.mockReset();
    mockResetNovenaDaysAction.mockReset();
    mockRemoveNovenaAction.mockReset();
    mockToggleStandaloneNovenaDayAction.mockReset().mockResolvedValue({
      ok: true,
      completedDays: [true, true, false, false, false, false, false, false, false],
    });
    mockSaveStandaloneNovenaIntentionAction.mockReset();
    mockResetStandaloneNovenaDaysAction.mockReset();
    mockRemoveStandaloneNovenaAction.mockReset();
    mockUpdateNovenaReaderStepAction.mockReset();
    mockRevalidatePath.mockReset();
    mockRequireUser.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    setNavigatorOnline(true);
    Reflect.deleteProperty(window, 'requestIdleCallback');
    Reflect.deleteProperty(window, 'cancelIdleCallback');
  });

  it('stores offline pack, coalesces duplicate favourite/novena toggles, patches pack optimistically, and closes DB handles', async () => {
    const pack = createPackFixture(USER_A);
    await saveOfflinePack(pack);

    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'favourite',
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      desiredSaved: true,
    });
    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'favourite',
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      desiredSaved: false,
    });
    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'novena_day',
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      dayIndex: 2,
      completed: true,
    });
    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'novena_day',
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      dayIndex: 2,
      completed: false,
    });
    await enqueueOfflineMutation({
      userId: USER_B,
      kind: 'favourite',
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      desiredSaved: true,
    });

    const userAQueue = await listQueuedMutations(USER_A);
    expect(userAQueue).toHaveLength(2);
    expect(userAQueue[0]).toMatchObject({ kind: 'favourite', desiredSaved: false });
    expect(userAQueue[1]).toMatchObject({ kind: 'novena_day', dayIndex: 2, completed: false });

    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'favourite',
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      desiredSaved: true,
    });
    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'novena_day',
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      dayIndex: 1,
      completed: true,
    });

    const updatedPack = await readOfflinePack();
    expect(updatedPack?.favouriteSaintIds).toEqual([SAINT_ID]);
    expect(updatedPack?.novenaProgress[0]?.completed_days[1]).toBe(true);
    expect(updatedPack?.novenaProgress[0]?.completed_days[2]).toBe(false);
    expect(idbFactory.getOpenConnectionCount()).toBe(0);

    await removeQueuedMutation(userAQueue[0].id);
    const remaining = await listQueuedMutations(USER_A);
    expect(remaining.some((item) => item.id === userAQueue[0].id)).toBe(false);
  });

  it('defaults missing standalone novena arrays on older cached snapshots and replays standalone_novena_day mutations on reconnect', async () => {
    const legacyPack = {
      ...createPackFixture(USER_A),
      standaloneNovenas: undefined,
      standaloneNovenaProgress: undefined,
    } as unknown as OfflinePackPayload;

    await saveOfflinePack(legacyPack);
    const hydrated = await readOfflinePack();
    expect(hydrated?.standaloneNovenas).toEqual([]);
    expect(hydrated?.standaloneNovenaProgress).toEqual([]);

    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'standalone_novena_day',
      novenaId: STANDALONE_NOVENA_ID,
      novenaSlug: 'sacred-heart',
      dayIndex: 0,
      completed: true,
    });
    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'standalone_novena_day',
      novenaId: STANDALONE_NOVENA_ID,
      novenaSlug: 'sacred-heart',
      dayIndex: 0,
      completed: false,
    });
    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'standalone_novena_day',
      novenaId: STANDALONE_NOVENA_ID,
      novenaSlug: 'sacred-heart',
      dayIndex: 1,
      completed: true,
    });

    const queued = await listQueuedMutations(USER_A);
    expect(queued).toHaveLength(2);
    expect(queued[0]).toMatchObject({
      kind: 'standalone_novena_day',
      novenaId: STANDALONE_NOVENA_ID,
      dayIndex: 0,
      completed: false,
    });
    expect(queued[1]).toMatchObject({
      kind: 'standalone_novena_day',
      novenaId: STANDALONE_NOVENA_ID,
      dayIndex: 1,
      completed: true,
    });

    const patchedPack = await readOfflinePack();
    expect(patchedPack?.standaloneNovenaProgress).toHaveLength(1);
    expect(patchedPack?.standaloneNovenaProgress[0]?.completed_days[0]).toBe(false);
    expect(patchedPack?.standaloneNovenaProgress[0]?.completed_days[1]).toBe(true);

    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify(createPackFixture(USER_A)), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Saintly-Auth': 'authenticated',
          },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    setNavigatorOnline(true);

    render(
      <OfflineSyncProvider userId={USER_A}>
        <div>Standalone sync</div>
      </OfflineSyncProvider>,
    );

    await waitFor(() => {
      expect(mockToggleStandaloneNovenaDayAction).toHaveBeenCalledWith({
        novenaId: STANDALONE_NOVENA_ID,
        novenaSlug: 'sacred-heart',
        dayIndex: 0,
        completed: false,
      });
      expect(mockToggleStandaloneNovenaDayAction).toHaveBeenCalledWith({
        novenaId: STANDALONE_NOVENA_ID,
        novenaSlug: 'sacred-heart',
        dayIndex: 1,
        completed: true,
      });
    });

    await waitFor(async () => {
      expect(await listQueuedMutations(USER_A)).toEqual([]);
    });
  });

  it('queues FavouriteButton, SaintDetailView, and NovenaTracker toggles offline and replays them on reconnect', async () => {
    const pack = createPackFixture(USER_A);
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify(pack), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Saintly-Auth': 'authenticated',
          },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    setNavigatorOnline(false);

    render(
      <OfflineSyncProvider userId={USER_A}>
        <FavouriteButton saintId={SAINT_ID} saintSlug="joseph" saintName="Saint Joseph" initialSaved={false} />
        <SaintDetailView detail={createSaintDetailFixture(false)} activeTab="story" />
        <NovenaTracker
          userId={USER_A}
          saint={pack.saints[0]}
          novena={pack.saintNovenas[0]}
          initialCompletedDays={Array.from({ length: 9 }, () => false)}
          initialIntention="Private family intention"
          initialHasProgressRow
          initialReaderStep={1}
        />
      </OfflineSyncProvider>,
    );

    const favButtons = screen.getAllByRole('button', { name: 'Save Saint Joseph to favourites' });
    expect(favButtons).toHaveLength(2);
    fireEvent.click(favButtons[0]);

    await waitFor(async () => {
      const queued = await listQueuedMutations(USER_A);
      expect(queued).toHaveLength(1);
      expect(queued[0]).toMatchObject({ kind: 'favourite', desiredSaved: true });
    });
    expect(mockToggleFavouriteAction).not.toHaveBeenCalled();

    // Toggling via SaintDetailView offline also queues without invoking the Server Action
    fireEvent.click(favButtons[1]);
    await waitFor(() => {
      expect(screen.getAllByText('Saved offline — will sync when connected.')).toHaveLength(2);
    });
    expect(mockToggleSaintFavouriteAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'I prayed day 1' }));

    await waitFor(async () => {
      const queued = await listQueuedMutations(USER_A);
      expect(queued).toHaveLength(2);
      expect(queued[1]).toMatchObject({ kind: 'novena_day', dayIndex: 0, completed: true });
    });
    expect(mockToggleNovenaDayAction).not.toHaveBeenCalled();
    expect(screen.getByText('Offline reading mode · 2 queued')).toBeInTheDocument();

    setNavigatorOnline(true);
    fireEvent(window, new Event('online'));

    await waitFor(() => {
      expect(mockToggleFavouriteAction).toHaveBeenCalledWith({
        saintId: SAINT_ID,
        saintSlug: 'joseph',
        desiredSaved: true,
      });
      expect(mockToggleNovenaDayAction).toHaveBeenCalledWith({
        saintId: SAINT_ID,
        saintSlug: 'joseph',
        dayIndex: 0,
        completed: true,
      });
    });

    await waitFor(async () => {
      expect(await listQueuedMutations(USER_A)).toEqual([]);
      expect(await readOfflinePack()).toMatchObject({ userId: USER_A });
    });

    expect(mockRouterRefresh).toHaveBeenCalled();
    expect(screen.getByText('Offline changes synced')).toBeInTheDocument();
  });

  it('purges dynamic caches, IndexedDB, and saintly:* localStorage on SIGNED_OUT and user switch', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        async () =>
          new Response(JSON.stringify(createPackFixture(USER_B)), {
            status: 200,
            headers: { 'X-Saintly-Auth': 'authenticated' },
          }),
      ),
    );

    await saveOfflinePack(createPackFixture(USER_A));
    storageMock.store.set(ACTIVE_USER_STORAGE_KEY, USER_A);
    storageMock.store.set(getReaderStepStorageKey(USER_A), '3');
    storageMock.store.set('keep-me', 'ok');

    const { rerender } = render(
      <OfflineSyncProvider userId={USER_A}>
        <div>Reader content</div>
      </OfflineSyncProvider>,
    );

    expect(authChangeCallbacks.length).toBeGreaterThan(0);
    authChangeCallbacks.forEach((cb) => cb('SIGNED_OUT', null));

    await waitFor(async () => {
      expect(swPostMessageSpy).toHaveBeenCalled();
      expect(swPostMessageSpy.mock.calls[0]?.[0]).toEqual({
        type: 'SAINTLY_PURGE_USER_CACHES',
      });
      expect(cacheDeleteSpy).toHaveBeenCalledWith('saintly-pages-html');
      expect(cacheDeleteSpy).toHaveBeenCalledWith('saintly-pages-rsc');
      expect(cacheDeleteSpy).not.toHaveBeenCalledWith('serwist-precache-v1');
      expect(await readOfflinePack()).toBeNull();
      expect(storageMock.store.has(getReaderStepStorageKey(USER_A))).toBe(false);
      expect(storageMock.store.get('keep-me')).toBe('ok');
    });

    await saveOfflinePack(createPackFixture(USER_A));
    storageMock.store.set(ACTIVE_USER_STORAGE_KEY, USER_A);
    storageMock.store.set(getReaderStepStorageKey(USER_A), '2');

    rerender(
      <OfflineSyncProvider userId={USER_B}>
        <div>Reader content B</div>
      </OfflineSyncProvider>,
    );

    await waitFor(async () => {
      expect(storageMock.store.get(ACTIVE_USER_STORAGE_KEY)).toBe(USER_B);
      expect(storageMock.store.has(getReaderStepStorageKey(USER_A))).toBe(false);
      const pack = await readOfflinePack();
      expect(pack?.userId).toBe(USER_B);
    });

    await purgeClientSessionData();
    rerender(
      <OfflineSyncProvider userId={null}>
        <div>Gate</div>
      </OfflineSyncProvider>,
    );
    expect(await readOfflinePack()).toBeNull();
  });

  it('OfflineFallbackClient hides protected content when signed out and renders cached saints/novenas with rubric rules when signed in', async () => {
    const { rerender } = render(<OfflineFallbackClient initialPathname="/saints/joseph" />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'You are offline' })).toBeInTheDocument();
    });
    expect(screen.queryByText('Saint Joseph')).not.toBeInTheDocument();
    expect(screen.queryByText('Private family intention')).not.toBeInTheDocument();

    const pack = createPackFixture(USER_A);
    await saveOfflinePack(pack);
    setNavigatorOnline(false);

    rerender(<OfflineFallbackClient key="novena" initialPathname="/saints/joseph/novena" />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Novena to Saint Joseph' })).toBeInTheDocument();
    });
    expect(screen.getByText('“Private family intention”')).toBeInTheDocument();
    expect(screen.getByText('(Mention your intention.)')).toHaveClass('rubric');
    expect(screen.getByText('Pray one Our Father, one Hail Mary and one Glory Be.')).not.toHaveClass(
      'rubric',
    );

    fireEvent.click(screen.getByRole('button', { name: 'I prayed day 1' }));

    await waitFor(async () => {
      expect(screen.getByText('1 of 9 days prayed')).toBeInTheDocument();
      const queued = await listQueuedMutations(USER_A);
      expect(queued).toHaveLength(1);
      expect(queued[0]).toMatchObject({ kind: 'novena_day', dayIndex: 0, completed: true });
    });
  });

  it('toggleFavouriteAction and toggleSaintFavouriteAction support idempotent desiredSaved replay', async () => {
    const deleteSpy = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    });
    const insertSpy = vi.fn().mockResolvedValue({ error: null });

    mockRequireUser.mockResolvedValue({
      user: { id: USER_A },
      supabase: {
        from: vi.fn(() => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { saint_id: SAINT_ID },
                  error: null,
                }),
              }),
            }),
          }),
          insert: insertSpy,
          delete: deleteSpy,
        })),
      },
    });

    const actualUserActions = await vi.importActual<typeof import('@/lib/saints/user-actions')>(
      '@/lib/saints/user-actions',
    );
    const actualSaintsActions = await vi.importActual<typeof import('@/app/(reader)/saints/actions')>(
      '@/app/(reader)/saints/actions',
    );

    const keepRes = await actualUserActions.toggleFavouriteAction({
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      desiredSaved: true,
    });
    expect(keepRes).toEqual({ ok: true, saved: true });
    expect(insertSpy).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();

    const removeRes = await actualSaintsActions.toggleSaintFavouriteAction({
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      desiredSaved: false,
    });
    expect(removeRes).toEqual({ ok: true, saved: false });
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });

  it('updateOfflinePackSyncMeta updates etag and lastCheckedAt without altering catalog arrays', async () => {
    const pack = createPackFixture(USER_A);
    await saveOfflinePack(pack);

    await updateOfflinePackSyncMeta({
      etag: '"etag-updated-1"',
      lastCheckedAt: 1700000000000,
    });

    const updated = await readOfflinePack();
    expect(updated?.etag).toBe('"etag-updated-1"');
    expect(updated?.lastCheckedAt).toBe(1700000000000);
    expect(updated?.saints).toHaveLength(1);
    expect(updated?.saints[0]?.slug).toBe('joseph');
    expect(updated?.dailyPrayers).toHaveLength(1);
    expect(updated?.favouriteSaintIds).toEqual([]);
  });

  it('runs prompt initial sync on empty IDB using FIRST_SYNC_IDLE_TIMEOUT_MS and hides "Syncing offline changes…" during background pack download', async () => {
    let resolvePackFetch: ((resp: Response) => void) | undefined;
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolvePackFetch = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const idleCalls: Array<number | undefined> = [];
    const requestIdleMock = vi.fn((cb: IdleRequestCallback, opts?: IdleRequestOptions) => {
      idleCalls.push(opts?.timeout);
      queueMicrotask(() => cb({ didTimeout: false, timeRemaining: () => 50 }));
      return 1;
    });
    const cancelIdleMock = vi.fn();
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      value: requestIdleMock,
    });
    Object.defineProperty(window, 'cancelIdleCallback', {
      configurable: true,
      value: cancelIdleMock,
    });

    render(
      <OfflineSyncProvider userId={USER_A}>
        <div>Empty IDB test</div>
      </OfflineSyncProvider>,
    );

    await waitFor(() => {
      expect(requestIdleMock).toHaveBeenCalledTimes(1);
      expect(idleCalls[0]).toBe(FIRST_SYNC_IDLE_TIMEOUT_MS);
      expect(FIRST_SYNC_IDLE_TIMEOUT_MS).toBeLessThanOrEqual(2000);
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/offline-pack',
        expect.objectContaining({
          credentials: 'same-origin',
          cache: 'no-store',
        }),
      );
    });

    // Empty queue background sync must NOT display "Syncing offline changes…"
    expect(screen.queryByText('Syncing offline changes…')).not.toBeInTheDocument();

    resolvePackFetch?.(
      new Response(JSON.stringify(createPackFixture(USER_A)), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Saintly-Auth': 'authenticated',
          ETag: '"initial-etag"',
        },
      }),
    );

    await waitFor(async () => {
      const stored = await readOfflinePack();
      expect(stored?.userId).toBe(USER_A);
      expect(stored?.etag).toBe('"initial-etag"');
      expect(typeof stored?.lastCheckedAt).toBe('number');
    });
  });

  it('skips /api/offline-pack inside cooldown and sends If-None-Match + updates meta on 304 after cooldown without re-warming portraits', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const freshPack: OfflinePackPayload = {
      ...createPackFixture(USER_A),
      etag: '"fresh-etag"',
      lastCheckedAt: Date.now() - 60_000,
    };
    await saveOfflinePack(freshPack);
    storageMock.store.set(ACTIVE_USER_STORAGE_KEY, USER_A);

    const { unmount } = render(
      <OfflineSyncProvider userId={USER_A}>
        <div>Cooldown active</div>
      </OfflineSyncProvider>,
    );

    // Wait enough ticks for reconciliation to finish; fetch must not be called inside cooldown
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(fetchMock).not.toHaveBeenCalled();
    unmount();

    // Now simulate expired cooldown
    const staleTimestamp = Date.now() - OFFLINE_PACK_SYNC_COOLDOWN_MS - 10_000;
    await saveOfflinePack({
      ...createPackFixture(USER_A),
      etag: '"stale-etag"',
      lastCheckedAt: staleTimestamp,
    });
    expect((await readOfflinePack())?.etag).toBe('"stale-etag"');

    const requestIdleMock = vi.fn((cb: IdleRequestCallback) => {
      queueMicrotask(() => cb({ didTimeout: false, timeRemaining: () => 50 }));
      return 7;
    });
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      value: requestIdleMock,
    });

    fetchMock.mockResolvedValueOnce(
      new Response(null, {
        status: 304,
        headers: {
          'X-Saintly-Auth': 'authenticated',
          ETag: '"refreshed-etag"',
        },
      }),
    );

    render(
      <OfflineSyncProvider userId={USER_A}>
        <div>Cooldown expired</div>
      </OfflineSyncProvider>,
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/offline-pack',
        expect.objectContaining({
          headers: expect.objectContaining({ 'If-None-Match': '"stale-etag"' }),
        }),
      );
    });

    await waitFor(async () => {
      const updated = await readOfflinePack();
      expect(updated).not.toBeNull();
      expect(updated?.etag).toBe('"refreshed-etag"');
      expect((updated?.lastCheckedAt ?? 0) > staleTimestamp).toBe(true);
    });

    // 304 must NOT re-warm core routes or portraits
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('warms only Today saint + favourite portraits on 200 and cancels pending idle sync on unmount or SIGNED_OUT', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');

    const baseSaint = createPackFixture(USER_A).saints[0];
    const otherSaints = [
      { ...baseSaint, id: 's-1', slug: 'alpha', feast_month: 1, feast_day: 2, portrait_path: 'alpha.jpg' },
      { ...baseSaint, id: 's-2', slug: 'beta', feast_month: 4, feast_day: 15, portrait_path: 'beta.jpg' },
      { ...baseSaint, id: 's-3', slug: 'gamma', feast_month: 7, feast_day: 22, portrait_path: 'gamma.jpg' },
      { ...baseSaint, id: 's-4', slug: 'delta', feast_month: 10, feast_day: 9, portrait_path: 'delta.jpg' },
    ];
    const localNow = resolveLocalCalendarParts(Intl.DateTimeFormat().resolvedOptions().timeZone);
    const todaySelection = selectSaintOfTheDay(otherSaints, {
      year: localNow.year,
      month: localNow.month,
      day: localNow.day,
    });
    const todaySaint = todaySelection!.saint;
    const favSaint = otherSaints.find((s) => s.id !== todaySaint.id)!;
    const nonWarmedSaints = otherSaints.filter(
      (s) => s.id !== todaySaint.id && s.id !== favSaint.id,
    );

    const pack: OfflinePackPayload = {
      ...createPackFixture(USER_A),
      saints: otherSaints,
      favouriteSaintIds: [favSaint.id],
    };

    const fetchedUrls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        fetchedUrls.push(url);
        if (url === '/api/offline-pack') {
          return new Response(JSON.stringify(pack), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'X-Saintly-Auth': 'authenticated',
              ETag: '"scoped-warm-etag"',
            },
          });
        }
        return new Response('ok', { status: 200 });
      }),
    );

    const { unmount } = render(
      <OfflineSyncProvider userId={USER_A}>
        <div>Scoped warm</div>
      </OfflineSyncProvider>,
    );

    await waitFor(() => {
      expect(fetchedUrls).toContain(
        `https://example.supabase.co/storage/v1/object/public/saint-portraits/${todaySaint.portrait_path}`,
      );
      expect(fetchedUrls).toContain(
        `https://example.supabase.co/storage/v1/object/public/saint-portraits/${favSaint.portrait_path}`,
      );
    });

    expect(fetchedUrls).toContain('/');
    expect(fetchedUrls).toContain('/saints');
    expect(fetchedUrls).toContain('/prayers');
    expect(fetchedUrls).toContain('/favourites');
    for (const skipped of nonWarmedSaints) {
      expect(fetchedUrls).not.toContain(
        `https://example.supabase.co/storage/v1/object/public/saint-portraits/${skipped.portrait_path}`,
      );
    }
    unmount();

    // Verify pending idle callback is cancelled on unmount & SIGNED_OUT
    await purgeClientSessionData();
    const cancelIdleMock = vi.fn();
    const requestIdleMock = vi.fn().mockReturnValue(42);
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      value: requestIdleMock,
    });
    Object.defineProperty(window, 'cancelIdleCallback', {
      configurable: true,
      value: cancelIdleMock,
    });

    const { unmount: unmountCancelled } = render(
      <OfflineSyncProvider userId={USER_A}>
        <div>Cancel idle</div>
      </OfflineSyncProvider>,
    );

    await waitFor(() => {
      expect(requestIdleMock).toHaveBeenCalledTimes(1);
    });
    authChangeCallbacks.forEach((cb) => cb('SIGNED_OUT', null));
    expect(cancelIdleMock).toHaveBeenCalledWith(42);
    unmountCancelled();
  });

  it('displays "Syncing offline changes…" only while flushing queued mutations', async () => {
    let resolveReplay: ((val: { ok: true; saved: boolean }) => void) | undefined;
    const slowReplay = vi.fn(
      () =>
        new Promise<{ ok: true; saved: boolean }>((resolve) => {
          resolveReplay = resolve;
        }),
    );

    await enqueueOfflineMutation({
      userId: USER_A,
      kind: 'favourite',
      saintId: SAINT_ID,
      saintSlug: 'joseph',
      desiredSaved: true,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify(createPackFixture(USER_A)), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'X-Saintly-Auth': 'authenticated',
            },
          }),
      ),
    );

    render(
      <OfflineSyncProvider userId={USER_A} replayFavourite={slowReplay}>
        <div>Queue flush banner</div>
      </OfflineSyncProvider>,
    );

    await waitFor(() => {
      expect(slowReplay).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Syncing offline changes…')).toBeInTheDocument();
    });

    resolveReplay?.({ ok: true, saved: true });

    await waitFor(() => {
      expect(screen.queryByText('Syncing offline changes…')).not.toBeInTheDocument();
      expect(screen.getByText('Offline changes synced')).toBeInTheDocument();
    });
  });
});
