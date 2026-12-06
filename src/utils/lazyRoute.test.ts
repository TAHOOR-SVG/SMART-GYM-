import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearChunkReloadFlag,
  isDynamicImportError,
  loadWithRetry,
  shouldAttemptChunkReload,
  type StorageLike,
} from './lazyRoute.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('isDynamicImportError recognizes Vite/browser module fetch failures only', () => {
  assert.equal(
    isDynamicImportError(
      new TypeError(
        'Failed to fetch dynamically imported module: https://example.run.app/src/pages/dashboard/DashboardPage.tsx'
      )
    ),
    true
  );
  assert.equal(isDynamicImportError(new Error('Importing a module script failed.')), true);
  assert.equal(isDynamicImportError(new Error('504 Outdated Optimize Dep')), true);
  assert.equal(isDynamicImportError(new Error('Cannot read properties of undefined')), false);
});

test('shouldAttemptChunkReload enforces cooldown and clears after recovery', () => {
  const storage = createMemoryStorage();
  assert.equal(shouldAttemptChunkReload(storage, 'dashboard', 10_000, 15_000), true);
  assert.equal(shouldAttemptChunkReload(storage, 'dashboard', 12_000, 15_000), false);
  assert.equal(shouldAttemptChunkReload(storage, 'dashboard', 26_000, 15_000), true);

  clearChunkReloadFlag(storage, 'dashboard');
  assert.equal(shouldAttemptChunkReload(storage, 'dashboard', 27_000, 15_000), true);
});

test('loadWithRetry recovers from transient dynamic import failure without reloading', async () => {
  const storage = createMemoryStorage();
  let attempts = 0;
  let reloaded = false;

  const result = await loadWithRetry(
    async () => {
      attempts += 1;
      if (attempts < 2) {
        throw new TypeError('Failed to fetch dynamically imported module: /src/pages/dashboard/DashboardPage.tsx');
      }
      return { default: 'DashboardComponent' };
    },
    {
      routeKey: 'dashboard',
      maxRetries: 2,
      retryDelaysMs: [0, 0],
      storage,
      onReload: () => {
        reloaded = true;
      },
    }
  );

  assert.equal(attempts, 2);
  assert.equal(reloaded, false);
  assert.deepEqual(result, { default: 'DashboardComponent' });
});

test('loadWithRetry does not retry non-import runtime errors', async () => {
  const storage = createMemoryStorage();
  let attempts = 0;

  await assert.rejects(
    () =>
      loadWithRetry(
        async () => {
          attempts += 1;
          throw new ReferenceError('Unexpected runtime bug');
        },
        {
          routeKey: 'dashboard',
          maxRetries: 2,
          retryDelaysMs: [0, 0],
          storage,
        }
      ),
    /Unexpected runtime bug/
  );

  assert.equal(attempts, 1);
});

test('loadWithRetry stops throwing loop if reload cooldown already active', async () => {
  const storage = createMemoryStorage();
  shouldAttemptChunkReload(storage, 'dashboard', 1000, 15_000);

  await assert.rejects(
    () =>
      loadWithRetry(
        async () => {
          throw new TypeError('Failed to fetch dynamically imported module: /src/pages/dashboard/DashboardPage.tsx');
        },
        {
          routeKey: 'dashboard',
          maxRetries: 1,
          retryDelaysMs: [0],
          storage,
          now: () => 5000,
          onReload: () => {
            throw new Error('Should not reload again inside cooldown');
          },
        }
      ),
    /Failed to fetch dynamically imported module/
  );
});
