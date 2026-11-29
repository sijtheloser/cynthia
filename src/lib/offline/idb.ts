import { OFFLINE_IDB_NAME } from '@/lib/offline/purge';
import type { DailyPrayerCategory } from '@/lib/saints/queries';
import type { NovenaDayEntry } from '@/lib/supabase/database.types';

export const OFFLINE_IDB_VERSION = 1;
export const PACK_STORE_NAME = 'pack';
export const PACK_CURRENT_KEY = 'current';
export const MUTATION_QUEUE_STORE_NAME = 'mutation_queue';
export const OFFLINE_QUEUE_EVENT = 'saintly:offline-queue-changed';

export interface OfflineSaintRecord {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  feast_month: number;
  feast_day: number;
  rank: string | null;
  lived: string | null;
  patron_of: string[];
  honours: string | null;
  teaser: string | null;
  background: string;
  life: string[];
  message_quote: string | null;
  message_source: string | null;
  message_text: string | null;
  portrait_path: string | null;
  portrait_alt: string;
  portrait_credit: string | null;
  portrait_pos_x: number;
  portrait_pos_y: number;
  tint_primary: string;
  tint_secondary: string;
  source_url: string | null;
}

export interface OfflineDailyPrayerRecord {
  id: string;
  slug: string;
  title: string;
  category: DailyPrayerCategory;
  kind: string;
  note: string | null;
  text: string[];
  sort_order: number;
}

export interface OfflineSaintPrayerRecord {
  id: string;
  saint_id: string;
  slug: string;
  title: string;
  kind: string;
  note: string | null;
  text: string[];
  sort_order: number;
}

export interface OfflineSaintNovenaRecord {
  id: string;
  saint_id: string;
  title: string;
  when_prayed: string | null;
  opening: string[];
  closing: string[];
  invocation: string;
  days: NovenaDayEntry[];
}

export interface OfflineNovenaProgressRecord {
  saint_id: string;
  completed_days: boolean[];
  intention: string | null;
  completed_at: string | null;
  updated_at: string;
}

export interface OfflinePackPayload {
  version: 1;
  userId: string;
  syncedAt: string;
  saints: OfflineSaintRecord[];
  dailyPrayers: OfflineDailyPrayerRecord[];
  saintPrayers: OfflineSaintPrayerRecord[];
  saintNovenas: OfflineSaintNovenaRecord[];
  favouriteSaintIds: string[];
  novenaProgress: OfflineNovenaProgressRecord[];
}

export type OfflineQueuedMutation =
  | {
      id: string;
      userId: string;
      kind: 'favourite';
      saintId: string;
      saintSlug: string;
      desiredSaved: boolean;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      kind: 'novena_day';
      saintId: string;
      saintSlug: string;
      dayIndex: number;
      completed: boolean;
      createdAt: number;
    };

export type EnqueueOfflineMutationInput =
  | {
      userId: string;
      kind: 'favourite';
      saintId: string;
      saintSlug: string;
      desiredSaved: boolean;
    }
  | {
      userId: string;
      kind: 'novena_day';
      saintId: string;
      saintSlug: string;
      dayIndex: number;
      completed: boolean;
    };

function notifyQueueChanged(): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
    return;
  }
  try {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
  } catch {
    // Ignore event dispatch failures in restricted environments.
  }
}

let lastMutationTimestamp = 0;

function nextMutationTimestamp(): number {
  lastMutationTimestamp = Math.max(Date.now(), lastMutationTimestamp + 1);
  return lastMutationTimestamp;
}

function generateMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.open !== 'function') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(OFFLINE_IDB_NAME, OFFLINE_IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PACK_STORE_NAME)) {
          db.createObjectStore(PACK_STORE_NAME);
        }
        if (!db.objectStoreNames.contains(MUTATION_QUEUE_STORE_NAME)) {
          db.createObjectStore(MUTATION_QUEUE_STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // Ignore close errors.
          }
        };
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function withOfflineDb<T>(
  mode: IDBTransactionMode,
  storeNames: string[],
  executor: (tx: IDBTransaction, setResult: (value: T) => void) => void,
  fallback: T,
): Promise<T> {
  const db = await openOfflineDb();
  if (!db) return fallback;

  return new Promise<T>((resolve) => {
    let settled = false;
    let result: T = fallback;

    const closeDb = () => {
      try {
        db.close();
      } catch {
        // Ignore close errors.
      }
    };

    const settle = (value: T) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };

    try {
      const tx = db.transaction(storeNames, mode);
      tx.oncomplete = () => {
        closeDb();
        settle(result);
      };
      tx.onerror = () => {
        closeDb();
        settle(fallback);
      };
      tx.onabort = () => {
        closeDb();
        settle(fallback);
      };

      executor(tx, (value) => {
        result = value;
      });
    } catch {
      closeDb();
      settle(fallback);
    }
  });
}

function normalizeDays(raw: readonly boolean[] | null | undefined): boolean[] {
  return Array.from({ length: 9 }, (_, index) => Boolean(raw?.[index]));
}

/**
 * Pure helper that applies queued offline mutations onto a cached offline pack snapshot.
 */
export function applyQueuedMutationsToPack(
  pack: OfflinePackPayload,
  mutations: readonly OfflineQueuedMutation[],
): OfflinePackPayload {
  const favouriteSet = new Set(pack.favouriteSaintIds);
  const progressMap = new Map<string, OfflineNovenaProgressRecord>();
  for (const row of pack.novenaProgress) {
    progressMap.set(row.saint_id, {
      ...row,
      completed_days: normalizeDays(row.completed_days),
    });
  }

  for (const mutation of mutations) {
    if (mutation.userId !== pack.userId) continue;

    if (mutation.kind === 'favourite') {
      if (mutation.desiredSaved) {
        favouriteSet.add(mutation.saintId);
      } else {
        favouriteSet.delete(mutation.saintId);
      }
      continue;
    }

    if (mutation.dayIndex < 0 || mutation.dayIndex > 8) continue;
    const existing = progressMap.get(mutation.saintId);
    const nextDays = normalizeDays(existing?.completed_days);
    nextDays[mutation.dayIndex] = mutation.completed;
    const nowIso = new Date().toISOString();
    progressMap.set(mutation.saintId, {
      saint_id: mutation.saintId,
      completed_days: nextDays,
      intention: existing?.intention ?? null,
      completed_at: nextDays.every(Boolean) ? existing?.completed_at ?? nowIso : null,
      updated_at: nowIso,
    });
  }

  return {
    ...pack,
    favouriteSaintIds: Array.from(favouriteSet),
    novenaProgress: Array.from(progressMap.values()),
  };
}

export async function saveOfflinePack(pack: OfflinePackPayload): Promise<void> {
  await withOfflineDb<void>(
    'readwrite',
    [PACK_STORE_NAME],
    (tx) => {
      tx.objectStore(PACK_STORE_NAME).put(pack, PACK_CURRENT_KEY);
    },
    undefined,
  );
}

export async function readOfflinePack(): Promise<OfflinePackPayload | null> {
  return withOfflineDb<OfflinePackPayload | null>(
    'readonly',
    [PACK_STORE_NAME],
    (tx, setResult) => {
      const req = tx.objectStore(PACK_STORE_NAME).get(PACK_CURRENT_KEY);
      req.onsuccess = () => {
        const value = req.result as OfflinePackPayload | undefined;
        setResult(value && value.version === 1 ? value : null);
      };
    },
    null,
  );
}

function isSameCoalescedTarget(
  existing: OfflineQueuedMutation,
  incoming: EnqueueOfflineMutationInput,
): boolean {
  if (existing.userId !== incoming.userId || existing.kind !== incoming.kind) {
    return false;
  }
  if (existing.saintId !== incoming.saintId) {
    return false;
  }
  if (existing.kind === 'novena_day' && incoming.kind === 'novena_day') {
    return existing.dayIndex === incoming.dayIndex;
  }
  return existing.kind === 'favourite' && incoming.kind === 'favourite';
}

export async function enqueueOfflineMutation(
  input: EnqueueOfflineMutationInput,
): Promise<OfflineQueuedMutation> {
  const createdAt = nextMutationTimestamp();
  const mutation: OfflineQueuedMutation =
    input.kind === 'favourite'
      ? {
          id: generateMutationId(),
          userId: input.userId,
          kind: 'favourite',
          saintId: input.saintId,
          saintSlug: input.saintSlug,
          desiredSaved: input.desiredSaved,
          createdAt,
        }
      : {
          id: generateMutationId(),
          userId: input.userId,
          kind: 'novena_day',
          saintId: input.saintId,
          saintSlug: input.saintSlug,
          dayIndex: input.dayIndex,
          completed: input.completed,
          createdAt,
        };

  await withOfflineDb<void>(
    'readwrite',
    [MUTATION_QUEUE_STORE_NAME, PACK_STORE_NAME],
    (tx) => {
      const queueStore = tx.objectStore(MUTATION_QUEUE_STORE_NAME);
      const packStore = tx.objectStore(PACK_STORE_NAME);

      const listReq = queueStore.getAll();
      listReq.onsuccess = () => {
        const existingItems = (listReq.result ?? []) as OfflineQueuedMutation[];
        for (const existing of existingItems) {
          if (isSameCoalescedTarget(existing, input)) {
            queueStore.delete(existing.id);
          }
        }
        queueStore.put(mutation);
      };

      const packReq = packStore.get(PACK_CURRENT_KEY);
      packReq.onsuccess = () => {
        const currentPack = packReq.result as OfflinePackPayload | undefined;
        if (currentPack && currentPack.version === 1 && currentPack.userId === input.userId) {
          const updatedPack = applyQueuedMutationsToPack(currentPack, [mutation]);
          packStore.put(updatedPack, PACK_CURRENT_KEY);
        }
      };
    },
    undefined,
  );

  notifyQueueChanged();
  return mutation;
}

export async function listQueuedMutations(userId?: string): Promise<OfflineQueuedMutation[]> {
  return withOfflineDb<OfflineQueuedMutation[]>(
    'readonly',
    [MUTATION_QUEUE_STORE_NAME],
    (tx, setResult) => {
      const req = tx.objectStore(MUTATION_QUEUE_STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = ((req.result ?? []) as OfflineQueuedMutation[])
          .filter((row) => !userId || row.userId === userId)
          .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
        setResult(rows);
      };
    },
    [],
  );
}

export async function removeQueuedMutation(id: string): Promise<void> {
  await withOfflineDb<void>(
    'readwrite',
    [MUTATION_QUEUE_STORE_NAME],
    (tx) => {
      tx.objectStore(MUTATION_QUEUE_STORE_NAME).delete(id);
    },
    undefined,
  );
  notifyQueueChanged();
}

export async function clearOfflineIdbStores(): Promise<void> {
  await withOfflineDb<void>(
    'readwrite',
    [PACK_STORE_NAME, MUTATION_QUEUE_STORE_NAME],
    (tx) => {
      tx.objectStore(PACK_STORE_NAME).clear();
      tx.objectStore(MUTATION_QUEUE_STORE_NAME).clear();
    },
    undefined,
  );
  notifyQueueChanged();
}
