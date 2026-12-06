import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const CHUNK_RELOAD_STORAGE_PREFIX = 'sg_chunk_reload_';
const DEFAULT_COOLDOWN_MS = 15_000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  const normalized = message.toLowerCase();
  return (
    normalized.includes('failed to fetch dynamically imported module') ||
    normalized.includes('importing a module script failed') ||
    normalized.includes('error loading dynamically imported module') ||
    normalized.includes('loading chunk') ||
    normalized.includes('loading css chunk') ||
    normalized.includes('outdated optimize dep')
  );
}

export function shouldAttemptChunkReload(
  storage: StorageLike | null | undefined,
  routeKey: string,
  nowMs: number = Date.now(),
  cooldownMs: number = DEFAULT_COOLDOWN_MS
): boolean {
  if (!storage) return false;
  const key = `${CHUNK_RELOAD_STORAGE_PREFIX}${routeKey}`;
  try {
    const raw = storage.getItem(key);
    if (raw) {
      const lastAttempt = Number(raw);
      if (Number.isFinite(lastAttempt) && nowMs - lastAttempt < cooldownMs) {
        return false;
      }
    }
    storage.setItem(key, String(nowMs));
    return true;
  } catch {
    return false;
  }
}

export function clearChunkReloadFlag(
  storage: StorageLike | null | undefined,
  routeKey: string
): void {
  if (!storage) return;
  try {
    storage.removeItem(`${CHUNK_RELOAD_STORAGE_PREFIX}${routeKey}`);
  } catch {
    // Ignore storage access restrictions
  }
}

function getBrowserSessionStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface LoadWithRetryOptions {
  routeKey: string;
  maxRetries?: number;
  retryDelaysMs?: number[];
  storage?: StorageLike | null;
  onReload?: () => void;
  now?: () => number;
}

export async function loadWithRetry<T>(
  importer: () => Promise<T>,
  options: LoadWithRetryOptions
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const retryDelaysMs = options.retryDelaysMs ?? [250, 650];
  const storage =
    options.storage === undefined ? getBrowserSessionStorage() : options.storage;
  const now = options.now ?? (() => Date.now());
  const triggerReload =
    options.onReload ??
    (typeof window !== 'undefined' ? () => window.location.reload() : undefined);

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const mod = await importer();
      clearChunkReloadFlag(storage, options.routeKey);
      return mod;
    } catch (error) {
      lastError = error;
      if (!isDynamicImportError(error)) {
        throw error;
      }
      if (attempt < maxRetries) {
        const delayMs = retryDelaysMs[attempt] ?? retryDelaysMs[retryDelaysMs.length - 1] ?? 400;
        if (delayMs > 0) {
          await wait(delayMs);
        }
      }
    }
  }

  if (
    triggerReload &&
    isDynamicImportError(lastError) &&
    shouldAttemptChunkReload(storage, options.routeKey, now())
  ) {
    triggerReload();
    return new Promise<T>(() => {
      // Keep Suspense fallback visible while browser reloads cleanly
    });
  }

  throw lastError;
}

export function lazyRoute<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  routeKey: string
): LazyExoticComponent<T> {
  return lazy(() => loadWithRetry(importer, { routeKey }));
}
