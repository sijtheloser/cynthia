import { expect, test } from '@playwright/test';
import {
  cleanupE2EUsers,
  createE2EUser,
  createServiceClient,
  signInViaMagicLinkCallback,
} from './helpers/e2e-fixtures';

test.describe('Offline PWA caching, mutation queue sync, and Sign Out purge', () => {
  const createdUserIds: string[] = [];

  test.use({ viewport: { width: 390, height: 844 } });

  test.afterAll(async () => {
    await cleanupE2EUsers(createdUserIds);
  });

  test('unauthenticated Sign-In Gate responses are never stored in saintly-pages caches', async ({
    page,
  }) => {
    await page.goto('/saints/francis');
    await expect(
      page.getByRole('heading', { name: 'Sign in to read about Saint Francis of Assisi' }),
    ).toBeVisible();

    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    const hasController = await page.evaluate(() => Boolean(navigator.serviceWorker?.controller));
    if (!hasController) {
      await page.reload();
      await page.evaluate(async () => {
        if ('serviceWorker' in navigator) {
          await navigator.serviceWorker.ready;
        }
      });
    }

    await page.waitForTimeout(400);

    const cacheNames = await page.evaluate(async () => {
      if (typeof caches === 'undefined') return [];
      return caches.keys();
    });

    const authPageCaches = cacheNames.filter(
      (name) =>
        name.startsWith('saintly-pages-html') || name.startsWith('saintly-pages-rsc'),
    );
    expect(authPageCaches).toEqual([]);
  });

  test('signed-in offline reading, queued novena sync on reconnect, and Sign Out full purge', async ({
    context,
    page,
  }) => {
    const user = await createE2EUser({ role: 'user', prefix: 'offline-e2e' });
    createdUserIds.push(user.id);

    const serviceClient = createServiceClient();
    const { data: francisRow, error: francisError } = await serviceClient
      .from('saints')
      .select('id')
      .eq('slug', 'francis')
      .single();

    if (francisError || !francisRow) {
      throw new Error(`Could not locate seeded Saint Francis record: ${francisError?.message}`);
    }

    await signInViaMagicLinkCallback(page, user.email, '/');

    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    const hasController = await page.evaluate(() => Boolean(navigator.serviceWorker?.controller));
    if (!hasController) {
      await page.reload();
      await expect
        .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), {
          timeout: 15_000,
        })
        .toBe(true);
    }

    await page.goto('/saints/francis');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Saint Francis of Assisi', exact: true }),
    ).toBeVisible();

    await page.goto('/saints/francis/novena');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Novena to Saint Francis', exact: true }),
    ).toBeVisible();

    // Wait until IndexedDB offline pack & Service Worker HTML caches have populated cleanly
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const packReady = await new Promise<boolean>((resolve) => {
              const req = indexedDB.open('saintly-offline', 1);
              req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('pack')) db.createObjectStore('pack');
                if (!db.objectStoreNames.contains('mutation_queue')) {
                  db.createObjectStore('mutation_queue', { keyPath: 'id' });
                }
              };
              req.onerror = () => resolve(false);
              req.onsuccess = () => {
                const db = req.result;
                try {
                  const tx = db.transaction(['pack'], 'readonly');
                  const getReq = tx.objectStore('pack').get('current');
                  getReq.onsuccess = () => {
                    const pack = getReq.result as
                      | { saints?: Array<{ slug: string }> }
                      | undefined;
                    const hasFrancis = Boolean(
                      pack?.saints?.some((saint) => saint.slug === 'francis'),
                    );
                    resolve(hasFrancis);
                  };
                  getReq.onerror = () => resolve(false);
                  tx.oncomplete = () => db.close();
                } catch {
                  db.close();
                  resolve(false);
                }
              };
            });

            const cacheNames = await caches.keys();
            if (!cacheNames.includes('saintly-pages-html')) {
              return { packReady, cachedPaths: [] as string[] };
            }
            const cache = await caches.open('saintly-pages-html');
            const requests = await cache.keys();
            const cachedPaths = requests.map((req) => new URL(req.url).pathname);
            return { packReady, cachedPaths };
          }),
        { timeout: 20_000 },
      )
      .toEqual({
        packReady: true,
        cachedPaths: expect.arrayContaining(['/saints/francis', '/saints/francis/novena']),
      });

    // Go offline and verify cached reading + offline mutation queue
    await context.setOffline(true);

    await page.goto('/saints/francis');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Saint Francis of Assisi', exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/wealthy cloth merchant/i)).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: 'Offline reading mode' }),
    ).toBeVisible();

    await page.goto('/saints/francis/novena');
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Novena to Saint Francis', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: 'Offline reading mode' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'I prayed day 1' }).click();
    await expect(page.getByText('1 of 9 days prayed')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark day 1 as not prayed' })).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: /Offline reading mode.*1 queued/ }),
    ).toBeVisible();

    const queuedItems = await page.evaluate(async () => {
      return new Promise<Array<{ kind: string; dayIndex?: number; completed?: boolean }>>(
        (resolve) => {
          const req = indexedDB.open('saintly-offline', 1);
          req.onerror = () => resolve([]);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction(['mutation_queue'], 'readonly');
            const getAllReq = tx.objectStore('mutation_queue').getAll();
            getAllReq.onsuccess = () => resolve(getAllReq.result ?? []);
            getAllReq.onerror = () => resolve([]);
            tx.oncomplete = () => db.close();
          };
        },
      );
    });
    expect(queuedItems).toHaveLength(1);
    expect(queuedItems[0]).toMatchObject({
      kind: 'novena_day',
      dayIndex: 0,
      completed: true,
    });

    // Restore network and verify queued mutation flushes to Postgres
    await context.setOffline(false);

    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            return new Promise<number>((resolve) => {
              const req = indexedDB.open('saintly-offline', 1);
              req.onerror = () => resolve(-1);
              req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('mutation_queue')) {
                  db.close();
                  resolve(0);
                  return;
                }
                const tx = db.transaction(['mutation_queue'], 'readonly');
                const countReq = tx.objectStore('mutation_queue').count();
                countReq.onsuccess = () => resolve(countReq.result);
                countReq.onerror = () => resolve(-1);
                tx.oncomplete = () => db.close();
              };
            });
          }),
        { timeout: 20_000 },
      )
      .toBe(0);

    await expect
      .poll(
        async () => {
          const { data } = await serviceClient
            .from('user_novena_progress')
            .select('completed_days')
            .eq('user_id', user.id)
            .eq('saint_id', francisRow.id)
            .maybeSingle();
          return data?.completed_days?.[0] ?? false;
        },
        { timeout: 15_000 },
      )
      .toBe(true);

    // Sign Out and verify complete cache, IndexedDB, and localStorage purge
    await page.goto('/account');
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForURL((url) => url.pathname === '/login');

    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const cacheKeys = await caches.keys();
            const remainingCaches = cacheKeys.filter(
              (name) =>
                name.startsWith('saintly-pages-html') ||
                name.startsWith('saintly-pages-rsc'),
            );

            const dbs =
              typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
            const hasOfflineDb = dbs.some((db) => db.name === 'saintly-offline');

            let idbRecordCount = 0;
            if (hasOfflineDb) {
              idbRecordCount = await new Promise<number>((resolve) => {
                const req = indexedDB.open('saintly-offline');
                req.onerror = () => resolve(0);
                req.onsuccess = () => {
                  const db = req.result;
                  const storeNames = Array.from(db.objectStoreNames);
                  if (storeNames.length === 0) {
                    db.close();
                    resolve(0);
                    return;
                  }
                  const tx = db.transaction(storeNames, 'readonly');
                  let total = 0;
                  for (const name of storeNames) {
                    const countReq = tx.objectStore(name).count();
                    countReq.onsuccess = () => {
                      total += countReq.result;
                    };
                  }
                  tx.oncomplete = () => {
                    db.close();
                    resolve(total);
                  };
                  tx.onerror = () => {
                    db.close();
                    resolve(total);
                  };
                };
              });
            }

            const saintlyStorageKeys = Object.keys(localStorage).filter((key) =>
              key.startsWith('saintly:'),
            );

            return {
              remainingCaches,
              idbRecordCount,
              saintlyStorageKeys,
            };
          }),
        { timeout: 15_000 },
      )
      .toEqual({
        remainingCaches: [],
        idbRecordCount: 0,
        saintlyStorageKeys: [],
      });
  });
});
