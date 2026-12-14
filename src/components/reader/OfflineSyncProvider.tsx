'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { getSaintPortraitUrl } from '@/components/reader/SaintPortrait';
import {
  OFFLINE_QUEUE_EVENT,
  listQueuedMutations,
  readOfflinePack,
  removeQueuedMutation,
  saveOfflinePack,
  updateOfflinePackSyncMeta,
  type OfflinePackPayload,
} from '@/lib/offline/idb';
import {
  ACTIVE_USER_STORAGE_KEY,
  DYNAMIC_CACHE_PREFIXES,
  USER_STORAGE_KEY_PREFIX,
  purgeClientSessionData,
} from '@/lib/offline/purge';
import {
  resolveLocalCalendarParts,
  selectSaintOfTheDay,
  type CalendarDateParts,
} from '@/lib/saints/rotation';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export const OFFLINE_PACK_SYNC_COOLDOWN_MS = 20 * 60 * 1000;
export const FIRST_SYNC_IDLE_TIMEOUT_MS = 1500;
const REPEAT_SYNC_IDLE_TIMEOUT_MS = 5000;
const REPEAT_SYNC_FALLBACK_DELAY_MS = 500;
const MAX_WARMED_PORTRAITS = 20;

export type ReplayFavouriteFn = (input: {
  saintId: string;
  saintSlug: string;
  desiredSaved?: boolean;
}) => Promise<{ ok: true; saved: boolean } | { ok: false; error: string }>;

export type ReplayNovenaDayFn = (input: {
  saintId: string;
  saintSlug: string;
  dayIndex: number;
  completed: boolean;
}) => Promise<{ ok: true; completedDays: boolean[] } | { ok: false; error: string }>;

export type ReplayStandaloneNovenaDayFn = (input: {
  novenaId: string;
  novenaSlug: string;
  dayIndex: number;
  completed: boolean;
}) => Promise<{ ok: true; completedDays: boolean[] } | { ok: false; error: string }>;

export interface OfflineSyncContextValue {
  userId: string | null;
  isOnline: boolean;
  pendingCount: number;
  syncing: boolean;
}

export interface OfflineSyncProviderProps {
  userId: string | null;
  replayFavourite?: ReplayFavouriteFn;
  replayNovenaDay?: ReplayNovenaDayFn;
  replayStandaloneNovenaDay?: ReplayStandaloneNovenaDayFn;
  children: ReactNode;
}

const DEFAULT_OFFLINE_SYNC_CONTEXT: OfflineSyncContextValue = {
  userId: null,
  isOnline: true,
  pendingCount: 0,
  syncing: false,
};

const OfflineSyncContext = createContext<OfflineSyncContextValue>(DEFAULT_OFFLINE_SYNC_CONTEXT);

export function useOfflineSyncContext(): OfflineSyncContextValue {
  return useContext(OfflineSyncContext);
}

const CORE_WARM_ROUTES = ['/', '/saints', '/prayers', '/favourites'] as const;

type IdleSchedulerWindow = Window & {
  requestIdleCallback?: (
    callback: IdleRequestCallback,
    options?: IdleRequestOptions,
  ) => number;
  cancelIdleCallback?: (handle: number) => void;
};

function getLocalDateParts(): CalendarDateParts {
  let timeZone: string | undefined;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timeZone = undefined;
  }
  const localNow = resolveLocalCalendarParts(timeZone);
  return {
    year: localNow.year,
    month: localNow.month,
    day: localNow.day,
  };
}

function scheduleIdleTask(
  callback: () => void,
  idleTimeoutMs: number,
  fallbackDelayMs: number,
): () => void {
  if (typeof window !== 'undefined') {
    const win = window as IdleSchedulerWindow;
    if (typeof win.requestIdleCallback === 'function') {
      const handle = win.requestIdleCallback(
        () => {
          callback();
        },
        { timeout: idleTimeoutMs },
      );
      return () => {
        if (typeof win.cancelIdleCallback === 'function') {
          win.cancelIdleCallback(handle);
        }
      };
    }
  }

  const timer = setTimeout(callback, fallbackDelayMs);
  return () => {
    clearTimeout(timer);
  };
}

async function hasAnyStaleClientSessionData(): Promise<boolean> {
  if (typeof localStorage !== 'undefined') {
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith(USER_STORAGE_KEY_PREFIX)) {
          return true;
        }
      }
    } catch {
      // Ignore storage read errors.
    }
  }

  if (typeof caches !== 'undefined') {
    try {
      const names = await caches.keys();
      if (names.some((name) => DYNAMIC_CACHE_PREFIXES.some((prefix) => name.startsWith(prefix)))) {
        return true;
      }
    } catch {
      // Ignore cache API errors.
    }
  }

  const [pack, queued] = await Promise.all([readOfflinePack(), listQueuedMutations()]);
  return pack !== null || queued.length > 0;
}

async function warmReaderRoutesAndPortraits(
  pack: OfflinePackPayload,
  signal?: AbortSignal,
): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) {
    return;
  }

  for (const route of CORE_WARM_ROUTES) {
    if (signal?.aborted || navigator.onLine === false) return;
    try {
      await fetch(route, {
        credentials: 'same-origin',
        headers: { Accept: 'text/html' },
        signal,
      });
    } catch {
      // Best-effort warming.
    }
  }

  const todaySelection = selectSaintOfTheDay(pack.saints, getLocalDateParts());
  const favouriteSet = new Set(pack.favouriteSaintIds);
  const targetSaints = [
    ...(todaySelection ? [todaySelection.saint, ...todaySelection.coFeastSaints] : []),
    ...pack.saints.filter((saint) => favouriteSet.has(saint.id)),
  ];

  const portraitUrls = Array.from(
    new Set(
      targetSaints
        .map((saint) => getSaintPortraitUrl(saint.portrait_path))
        .filter((url): url is string => Boolean(url)),
    ),
  ).slice(0, MAX_WARMED_PORTRAITS);

  for (let i = 0; i < portraitUrls.length; i += 3) {
    if (signal?.aborted || navigator.onLine === false) return;
    const batch = portraitUrls.slice(i, i + 3);
    await Promise.all(
      batch.map((url) =>
        fetch(url, { mode: 'no-cors', signal }).catch(() => undefined),
      ),
    );
  }
}

export function OfflineSyncProvider({
  userId,
  replayFavourite,
  replayNovenaDay,
  replayStandaloneNovenaDay,
  children,
}: OfflineSyncProviderProps) {
  const router = useRouter();
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [flushingQueue, setFlushingQueue] = useState(false);
  const [syncedBannerVisible, setSyncedBannerVisible] = useState(false);

  const syncingRef = useRef(false);
  const signedOutRef = useRef(false);
  const syncAbortRef = useRef<AbortController | null>(null);
  const scheduledSyncCancelRef = useRef<(() => void) | null>(null);
  const syncedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelScheduledPackSync = useCallback(() => {
    scheduledSyncCancelRef.current?.();
    scheduledSyncCancelRef.current = null;
  }, []);

  const refreshPendingCount = useCallback(async () => {
    if (!userId) {
      setPendingCount(0);
      return;
    }
    const items = await listQueuedMutations(userId);
    setPendingCount(items.length);
  }, [userId]);

  const showSyncedNotice = useCallback(() => {
    setSyncedBannerVisible(true);
    if (syncedTimerRef.current) {
      clearTimeout(syncedTimerRef.current);
    }
    syncedTimerRef.current = setTimeout(() => {
      setSyncedBannerVisible(false);
    }, 5000);
  }, []);

  const fetchAndStoreOfflinePack = useCallback(
    async (options: { existingPack: OfflinePackPayload | null; bypassCooldown: boolean }) => {
      if (!userId || signedOutRef.current) return;
      if (typeof fetch !== 'function') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      syncAbortRef.current?.abort();
      const controller = new AbortController();
      syncAbortRef.current = controller;

      const headers: Record<string, string> = {};
      if (!options.bypassCooldown && options.existingPack?.etag) {
        headers['If-None-Match'] = options.existingPack.etag;
      }

      try {
        const response = await fetch('/api/offline-pack', {
          credentials: 'same-origin',
          cache: 'no-store',
          headers,
          signal: controller.signal,
        });

        if (controller.signal.aborted || signedOutRef.current) return;
        if (response.headers.get('X-Saintly-Auth') !== 'authenticated') return;

        if (response.status === 304) {
          await updateOfflinePackSyncMeta({
            etag: response.headers.get('ETag') ?? options.existingPack?.etag ?? null,
            lastCheckedAt: Date.now(),
          });
          return;
        }

        if (response.ok) {
          const pack = (await response.json()) as OfflinePackPayload;
          if (
            !controller.signal.aborted &&
            !signedOutRef.current &&
            pack &&
            pack.version === 1 &&
            pack.userId === userId
          ) {
            const enrichedPack: OfflinePackPayload = {
              ...pack,
              etag: response.headers.get('ETag') ?? pack.etag ?? null,
              lastCheckedAt: Date.now(),
            };
            await saveOfflinePack(enrichedPack);
            if (!controller.signal.aborted && !signedOutRef.current) {
              void warmReaderRoutesAndPortraits(enrichedPack, controller.signal);
            }
          }
        }
      } catch {
        // Ignore transient network errors or aborts when syncing offline snapshot.
      }
    },
    [userId],
  );

  const schedulePackSync = useCallback(
    (options: {
      existingPack: OfflinePackPayload | null;
      idleTimeoutMs: number;
      fallbackDelayMs: number;
    }) => {
      cancelScheduledPackSync();
      scheduledSyncCancelRef.current = scheduleIdleTask(
        () => {
          scheduledSyncCancelRef.current = null;
          void fetchAndStoreOfflinePack({
            existingPack: options.existingPack,
            bypassCooldown: false,
          });
        },
        options.idleTimeoutMs,
        options.fallbackDelayMs,
      );
    },
    [cancelScheduledPackSync, fetchAndStoreOfflinePack],
  );

  const syncUserOfflineState = useCallback(
    async (options?: { preloadedPack?: OfflinePackPayload | null }) => {
      if (!userId || syncingRef.current || signedOutRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await refreshPendingCount();
        return;
      }

      syncingRef.current = true;

      try {
        const queued = await listQueuedMutations(userId);
        let flushedCount = 0;

        if (queued.length > 0) {
          cancelScheduledPackSync();
          setFlushingQueue(true);

          try {
            let favFn = replayFavourite;
            let novenaFn = replayNovenaDay;
            let standaloneNovenaFn = replayStandaloneNovenaDay;

            if (!favFn || !novenaFn || !standaloneNovenaFn) {
              const actionsModule = await import('@/lib/saints/user-actions');
              favFn = favFn ?? actionsModule.toggleFavouriteAction;
              novenaFn = novenaFn ?? actionsModule.toggleNovenaDayAction;
              standaloneNovenaFn =
                standaloneNovenaFn ?? actionsModule.toggleStandaloneNovenaDayAction;
            }

            for (const item of queued) {
              if (
                signedOutRef.current ||
                (typeof navigator !== 'undefined' && navigator.onLine === false)
              ) {
                break;
              }

              try {
                const result =
                  item.kind === 'favourite'
                    ? await favFn({
                        saintId: item.saintId,
                        saintSlug: item.saintSlug,
                        desiredSaved: item.desiredSaved,
                      })
                    : item.kind === 'standalone_novena_day'
                      ? await standaloneNovenaFn({
                          novenaId: item.novenaId,
                          novenaSlug: item.novenaSlug,
                          dayIndex: item.dayIndex,
                          completed: item.completed,
                        })
                      : await novenaFn({
                          saintId: item.saintId,
                          saintSlug: item.saintSlug,
                          dayIndex: item.dayIndex,
                          completed: item.completed,
                        });

                if (result.ok) {
                  await removeQueuedMutation(item.id);
                  flushedCount += 1;
                } else {
                  break;
                }
              } catch {
                break;
              }
            }
          } finally {
            setFlushingQueue(false);
          }

          await refreshPendingCount();

          if (flushedCount > 0 && !signedOutRef.current) {
            showSyncedNotice();
            router.refresh();
            await fetchAndStoreOfflinePack({
              existingPack: null,
              bypassCooldown: true,
            });
          }
          return;
        }

        await refreshPendingCount();
        if (signedOutRef.current) return;

        const rawPack =
          options?.preloadedPack !== undefined ? options.preloadedPack : await readOfflinePack();
        if (signedOutRef.current) return;

        const existingPack = rawPack && rawPack.userId === userId ? rawPack : null;

        if (!existingPack) {
          schedulePackSync({
            existingPack: null,
            idleTimeoutMs: FIRST_SYNC_IDLE_TIMEOUT_MS,
            fallbackDelayMs: 0,
          });
          return;
        }

        const lastChecked = existingPack.lastCheckedAt ?? (Date.parse(existingPack.syncedAt) || 0);
        if (Date.now() - lastChecked < OFFLINE_PACK_SYNC_COOLDOWN_MS) {
          return;
        }

        schedulePackSync({
          existingPack,
          idleTimeoutMs: REPEAT_SYNC_IDLE_TIMEOUT_MS,
          fallbackDelayMs: REPEAT_SYNC_FALLBACK_DELAY_MS,
        });
      } finally {
        syncingRef.current = false;
      }
    },
    [
      cancelScheduledPackSync,
      fetchAndStoreOfflinePack,
      refreshPendingCount,
      replayFavourite,
      replayNovenaDay,
      replayStandaloneNovenaDay,
      router,
      schedulePackSync,
      showSyncedNotice,
      userId,
    ],
  );

  useEffect(() => {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof navigator.serviceWorker?.register === 'function'
    ) {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Service workers may be disabled in private browsing or test environments.
      });
    }
  }, []);

  useEffect(() => {
    signedOutRef.current = false;

    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine !== false);
    }

    let cancelled = false;

    async function reconcileSessionAndSync() {
      if (userId === null) {
        const hasStale = await hasAnyStaleClientSessionData();
        if (!cancelled && hasStale) {
          await purgeClientSessionData();
        }
        if (!cancelled) {
          setPendingCount(0);
        }
        return;
      }

      let storedActiveUserId: string | null = null;
      if (typeof localStorage !== 'undefined') {
        try {
          storedActiveUserId = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        } catch {
          storedActiveUserId = null;
        }
      }

      const existingPack = await readOfflinePack();
      const userChanged =
        (storedActiveUserId !== null && storedActiveUserId !== userId) ||
        (existingPack !== null && existingPack.userId !== userId);

      if (userChanged) {
        await purgeClientSessionData();
      }

      if (cancelled || signedOutRef.current) return;

      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
        } catch {
          // Ignore storage write errors in restricted browsing modes.
        }
      }

      await refreshPendingCount();
      if (
        !cancelled &&
        !signedOutRef.current &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        await syncUserOfflineState({ preloadedPack: userChanged ? null : existingPack });
      }
    }

    void reconcileSessionAndSync();

    let unsubscribeAuth: (() => void) | undefined;
    try {
      const supabase = createBrowserSupabaseClient();
      const authApi = supabase?.auth;
      if (authApi && typeof authApi.onAuthStateChange === 'function') {
        const { data } = authApi.onAuthStateChange((event, session) => {
          const sessionUserId = session?.user?.id ?? null;
          if (
            event === 'SIGNED_OUT' ||
            (userId !== null && sessionUserId !== null && sessionUserId !== userId)
          ) {
            signedOutRef.current = true;
            cancelScheduledPackSync();
            syncAbortRef.current?.abort();
            void purgeClientSessionData();
          }
        });
        unsubscribeAuth = () => data.subscription.unsubscribe();
      }
    } catch {
      // Ignore if Supabase browser env vars are absent in unit tests.
    }

    return () => {
      cancelled = true;
      cancelScheduledPackSync();
      syncAbortRef.current?.abort();
      unsubscribeAuth?.();
    };
  }, [cancelScheduledPackSync, refreshPendingCount, syncUserOfflineState, userId]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleOnline = () => {
      setIsOnline(true);
      void syncUserOfflineState();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleQueueChange = () => {
      void refreshPendingCount();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
    };
  }, [refreshPendingCount, syncUserOfflineState]);

  useEffect(() => {
    return () => {
      if (syncedTimerRef.current) {
        clearTimeout(syncedTimerRef.current);
      }
    };
  }, []);

  const contextValue = useMemo<OfflineSyncContextValue>(
    () => ({
      userId,
      isOnline,
      pendingCount,
      syncing: flushingQueue,
    }),
    [flushingQueue, isOnline, pendingCount, userId],
  );

  let statusLabel: string | null = null;
  if (!isOnline) {
    statusLabel =
      pendingCount > 0 ? `Offline reading mode · ${pendingCount} queued` : 'Offline reading mode';
  } else if (flushingQueue) {
    statusLabel = 'Syncing offline changes…';
  } else if (pendingCount > 0) {
    statusLabel = `${pendingCount} offline ${pendingCount === 1 ? 'change' : 'changes'} pending`;
  } else if (syncedBannerVisible) {
    statusLabel = 'Offline changes synced';
  }

  return (
    <OfflineSyncContext.Provider value={contextValue}>
      {children}
      {statusLabel ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-[calc(var(--tabbar-h)+10px+var(--safe-bottom))] left-1/2 z-50 w-[calc(100%-32px)] max-w-[440px] -translate-x-1/2"
        >
          <div
            className="pointer-events-auto flex min-h-[44px] items-center justify-between gap-3 rounded-full border px-4 py-1.5 text-xs font-semibold shadow-[var(--shadow-sm)]"
            style={{
              background: !isOnline ? 'var(--gold-soft)' : 'var(--surface)',
              borderColor: !isOnline ? 'var(--gold-ui)' : 'var(--line)',
              color: !isOnline ? 'var(--gold-ink)' : 'var(--ink)',
            }}
          >
            <span>{statusLabel}</span>
            {syncedBannerVisible && isOnline && !flushingQueue && pendingCount === 0 ? (
              <button
                type="button"
                onClick={() => setSyncedBannerVisible(false)}
                aria-label="Dismiss sync notice"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-2 text-xs font-semibold"
                style={{ color: 'var(--action-outline)' }}
              >
                Dismiss
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </OfflineSyncContext.Provider>
  );
}
