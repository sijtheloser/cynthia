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
  type OfflinePackPayload,
} from '@/lib/offline/idb';
import {
  ACTIVE_USER_STORAGE_KEY,
  DYNAMIC_CACHE_PREFIXES,
  USER_STORAGE_KEY_PREFIX,
  purgeClientSessionData,
} from '@/lib/offline/purge';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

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

  const portraitUrls = Array.from(
    new Set(
      pack.saints
        .map((saint) => getSaintPortraitUrl(saint.portrait_path))
        .filter((url): url is string => Boolean(url)),
    ),
  ).slice(0, 60);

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
  const [syncing, setSyncing] = useState(false);
  const [syncedBannerVisible, setSyncedBannerVisible] = useState(false);

  const syncingRef = useRef(false);
  const syncAbortRef = useRef<AbortController | null>(null);
  const syncedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const syncUserOfflineState = useCallback(async () => {
    if (!userId || syncingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await refreshPendingCount();
      return;
    }

    syncingRef.current = true;
    setSyncing(true);

    try {
      const queued = await listQueuedMutations(userId);
      let flushedCount = 0;

      if (queued.length > 0) {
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
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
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
      }

      await refreshPendingCount();

      if (flushedCount > 0) {
        showSyncedNotice();
        router.refresh();
      }

      if (typeof fetch === 'function' && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        syncAbortRef.current?.abort();
        const controller = new AbortController();
        syncAbortRef.current = controller;

        try {
          const response = await fetch('/api/offline-pack', {
            credentials: 'same-origin',
            cache: 'no-store',
            signal: controller.signal,
          });
          if (
            !controller.signal.aborted &&
            response.ok &&
            response.headers.get('X-Saintly-Auth') === 'authenticated'
          ) {
            const pack = (await response.json()) as OfflinePackPayload;
            if (!controller.signal.aborted && pack && pack.version === 1 && pack.userId === userId) {
              await saveOfflinePack(pack);
              void warmReaderRoutesAndPortraits(pack, controller.signal);
            }
          }
        } catch {
          // Ignore transient network errors or aborts when syncing offline snapshot.
        }
      }
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [
    refreshPendingCount,
    replayFavourite,
    replayNovenaDay,
    replayStandaloneNovenaDay,
    router,
    showSyncedNotice,
    userId,
  ]);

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

      if (cancelled) return;

      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
        } catch {
          // Ignore storage write errors in restricted browsing modes.
        }
      }

      await refreshPendingCount();
      if (!cancelled && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        await syncUserOfflineState();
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
      syncAbortRef.current?.abort();
      unsubscribeAuth?.();
    };
  }, [refreshPendingCount, syncUserOfflineState, userId]);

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
      syncing,
    }),
    [isOnline, pendingCount, syncing, userId],
  );

  let statusLabel: string | null = null;
  if (!isOnline) {
    statusLabel =
      pendingCount > 0 ? `Offline reading mode · ${pendingCount} queued` : 'Offline reading mode';
  } else if (syncing) {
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
            {syncedBannerVisible && isOnline && !syncing && pendingCount === 0 ? (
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
