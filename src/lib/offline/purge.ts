export const DYNAMIC_CACHE_PREFIXES = ['saintly-pages-html', 'saintly-pages-rsc'] as const;
export const OFFLINE_IDB_NAME = 'saintly-offline';
export const USER_STORAGE_KEY_PREFIX = 'saintly:';
export const ACTIVE_USER_STORAGE_KEY = 'saintly:activeUserId';

export function getReaderStepStorageKey(userId: string): string {
  return `${USER_STORAGE_KEY_PREFIX}${userId}:readerStep`;
}

function deleteIndexedDbSafely(name: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();

  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 500);
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };

    try {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = finish;
      request.onerror = finish;
      request.onblocked = finish;
    } catch {
      finish();
    }
  });
}

function notifyServiceWorkerPurge(): void {
  if (typeof navigator === 'undefined') return;
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: 'SAINTLY_PURGE_USER_CACHES' });
  } catch {
    // Ignore errors when no active service worker controller is attached.
  }
}

/**
 * Clears authenticated document/RSC caches, offline IndexedDB data, and user-scoped
 * localStorage keys so shared family devices never expose private intentions or gated
 * pages after sign-out or account switching.
 */
export async function purgeClientSessionData(): Promise<void> {
  notifyServiceWorkerPurge();

  if (typeof caches !== 'undefined') {
    try {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => DYNAMIC_CACHE_PREFIXES.some((prefix) => name.startsWith(prefix)))
          .map((name) => caches.delete(name)),
      );
    } catch {
      // Ignore storage access errors in restricted private browsing modes.
    }
  }

  await deleteIndexedDbSafely(OFFLINE_IDB_NAME);

  if (typeof localStorage !== 'undefined') {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith(USER_STORAGE_KEY_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors if localStorage is disabled.
    }
  }
}
