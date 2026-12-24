/**
 * IndexedDB is Goodnotes' durable offline database. Existing synchronous
 * localStorage calls are served by a compatibility cache, while every change
 * is committed to IndexedDB and can be flushed before the Electron window exits.
 */
const DB_NAME = "goodnotes-pdf-db";
const DB_VERSION = 4;
const APP_DATA_STORE = "app-data";
const MIGRATION_MARKER = "__goodnotes_legacy_localstorage_migrated_v1__";

type DbOperation =
  | { type: "put"; key: string; value: string }
  | { type: "delete"; key: string }
  | { type: "clear" };
type ScheduledWrite = { operation: DbOperation; timer: ReturnType<typeof setTimeout> };

// Batch app-data writes into fewer IndexedDB transactions. IndexedDB itself
// serializes overlapping readwrite transactions on this store; a global
// Promise chain only adds latency and prevents unrelated keys from progressing.
let databaseInstance: IDBDatabase | null = null;
let pendingOperations: DbOperation[] = [];
let batchInFlight: Promise<void> | null = null;
let batchKickTimer: ReturnType<typeof setTimeout> | null = null;
const scheduledWrites = new Map<string, ScheduledWrite>();
const activeOfflineTasks = new Set<Promise<unknown>>();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("pdfs")) db.createObjectStore("pdfs");
      if (!db.objectStoreNames.contains("pdf-chunks")) db.createObjectStore("pdf-chunks");
      if (!db.objectStoreNames.contains("cover-images")) db.createObjectStore("cover-images");
      if (!db.objectStoreNames.contains(APP_DATA_STORE)) db.createObjectStore(APP_DATA_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open Goodnotes offline database"));
    request.onblocked = () => reject(new Error("Goodnotes offline database upgrade is blocked by another open window"));
  });
}

function removeStoredKey(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_DATA_STORE, "readwrite");
    tx.objectStore(APP_DATA_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Could not remove offline data (${key})`));
    tx.onabort = () => reject(tx.error ?? new Error(`Removing offline data (${key}) was aborted`));
  });
}

function readAll(db: IDBDatabase): Promise<Record<string, string>> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_DATA_STORE, "readonly");
    const values: Record<string, string> = {};
    const request = tx.objectStore(APP_DATA_STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (typeof cursor.key === "string" && typeof cursor.value === "string") {
        values[cursor.key] = cursor.value;
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve(values);
    tx.onerror = () => reject(tx.error ?? new Error("Could not read offline app data"));
    tx.onabort = () => reject(tx.error ?? new Error("Reading offline app data was aborted"));
  });
}

function enqueueOperation(operation: DbOperation): void {
  pendingOperations.push(operation);
  // A tiny debounce lets the 180ms per-key coalescing timers expire together,
  // then commits their operations in one IndexedDB transaction.
  if (batchKickTimer) clearTimeout(batchKickTimer);
  batchKickTimer = setTimeout(() => {
    batchKickTimer = null;
    void startBatch().catch(() => undefined);
  }, 8);
}

function scheduleWrite(key: string, operation: DbOperation): void {
  const existing = scheduledWrites.get(key);
  if (existing) clearTimeout(existing.timer);
  const timer = setTimeout(() => {
    const scheduled = scheduledWrites.get(key);
    if (!scheduled) return;
    scheduledWrites.delete(key);
    enqueueOperation(scheduled.operation);
  }, 180);
  scheduledWrites.set(key, { operation, timer });
}

function flushScheduledWrites(): void {
  const scheduled = [...scheduledWrites.values()];
  scheduledWrites.clear();
  for (const item of scheduled) {
    clearTimeout(item.timer);
    pendingOperations.push(item.operation);
  }
}

function startBatch(): Promise<void> {
  if (batchKickTimer) {
    clearTimeout(batchKickTimer);
    batchKickTimer = null;
  }
  if (batchInFlight) return batchInFlight;
  if (pendingOperations.length === 0) return Promise.resolve();
  const db = databaseInstance;
  if (!db) return Promise.reject(new Error("Goodnotes offline database is not initialized"));

  const batch = pendingOperations.splice(0);
  const transactionPromise = new Promise<void>((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(APP_DATA_STORE, "readwrite");
      const store = tx.objectStore(APP_DATA_STORE);
      for (const operation of batch) {
        if (operation.type === "put") store.put(operation.value, operation.key);
        else if (operation.type === "delete") store.delete(operation.key);
        else store.clear();
      }
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save offline app data"));
    tx.onabort = () => reject(tx.error ?? new Error("Saving offline app data was aborted"));
  });

  let succeeded = false;
  batchInFlight = transactionPromise.then(() => {
    succeeded = true;
  }).catch((error) => {
    // Preserve failed operations so an explicit retry or app-close flush can retry.
    pendingOperations.unshift(...batch);
    throw error;
  }).finally(() => {
    batchInFlight = null;
    if (succeeded && pendingOperations.length > 0) void startBatch().catch(() => undefined);
  });
  return batchInFlight;
}

/** Register a direct IndexedDB operation so the Electron close handshake waits for it too. */
export function trackOfflineTask<T>(task: Promise<T>): Promise<T> {
  activeOfflineTasks.add(task);
  void task.then(
    () => activeOfflineTasks.delete(task),
    () => activeOfflineTasks.delete(task),
  );
  return task;
}

/** Wait until all queued localStorage-compatible writes are committed.
 * Progress is based on the number of durable IndexedDB transactions completed.
 */
export async function flushOfflineDatabase(
  onProgress?: (percentage: number) => void,
  options: { waitForTasks?: boolean } = {},
): Promise<void> {
  const waitForTasks = options.waitForTasks !== false;
  onProgress?.(0);
  let completed = 0;

  while (true) {
    flushScheduledWrites();

    if (batchInFlight) {
      await batchInFlight;
      continue;
    }

    if (pendingOperations.length > 0) {
      const batchSize = pendingOperations.length;
      await startBatch();
      completed += batchSize;
      const remaining = pendingOperations.length + scheduledWrites.size;
      const denominator = completed + remaining;
      onProgress?.(denominator > 0 ? Math.min(99, Math.round((completed / denominator) * 100)) : 99);
      continue;
    }

    if (waitForTasks && activeOfflineTasks.size > 0) {
      // PDF/chunk jobs are included for imports and shutdown, but should not
      // hold up an ordinary notebook ink-save operation.
      await Promise.all([...activeOfflineTasks]);
      continue;
    }

    if (scheduledWrites.size === 0 && pendingOperations.length === 0 && !batchInFlight
      && (!waitForTasks || activeOfflineTasks.size === 0)) break;
  }

  onProgress?.(100);
}

/** Migrate legacy browser data once, then expose an IndexedDB-backed cache. */
export async function initializeOfflineDatabase(): Promise<void> {
  if (typeof indexedDB === "undefined" || typeof window === "undefined") {
    throw new Error("This version of Goodnotes requires IndexedDB support.");
  }

  const db = await openDatabase();
  databaseInstance = db;
  const nativeStorage = window.localStorage;
  const saved = await readAll(db);
  const cache = new Map<string, string>();

  for (const [key, value] of Object.entries(saved)) {
    if (key !== MIGRATION_MARKER && !(key.startsWith("sb-") && key.endsWith("-auth-token"))) {
      cache.set(key, value);
    }
  }

  const obsoleteAuthKeys: string[] = [];
  const legacy: Record<string, string> = {};
  for (let index = 0; index < nativeStorage.length; index += 1) {
    const key = nativeStorage.key(index);
    if (!key) continue;
    if (key.startsWith("sb-") && key.endsWith("-auth-token")) {
      obsoleteAuthKeys.push(key);
      continue;
    }
    const value = nativeStorage.getItem(key);
    if (value !== null) legacy[key] = value;
  }

  // Crucial: the old localStorage snapshot must never overwrite newer IndexedDB
  // values on later launches. Prefer an existing database value, import only
  // missing keys, and commit the migration marker in the same transaction.
  if (saved[MIGRATION_MARKER] !== "complete") {
    const tx = db.transaction(APP_DATA_STORE, "readwrite");
    const store = tx.objectStore(APP_DATA_STORE);
    for (const [key, value] of Object.entries(legacy)) {
      if (!Object.prototype.hasOwnProperty.call(saved, key)) {
        store.put(value, key);
        cache.set(key, value);
      }
    }
    store.put("complete", MIGRATION_MARKER);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not complete the legacy data migration"));
      tx.onabort = () => reject(tx.error ?? new Error("Legacy data migration was aborted"));
    });
  }

  obsoleteAuthKeys.forEach((key) => nativeStorage.removeItem(key));

  // Remove any obsolete authentication keys that were left in the IndexedDB
  // app-data store by an earlier cloud-enabled build.
  for (const key of Object.keys(saved)) {
    if (key.startsWith("sb-") && key.endsWith("-auth-token")) {
      await removeStoredKey(db, key);
    }
  }

  const shim: Storage = {
    get length() { return cache.size; },
    clear() {
      cache.clear();
      for (const item of scheduledWrites.values()) clearTimeout(item.timer);
      scheduledWrites.clear();
      enqueueOperation({ type: "clear" });
    },
    getItem(key: string) {
      const normalizedKey = String(key);
      return cache.has(normalizedKey) ? cache.get(normalizedKey)! : null;
    },
    key(index: number) {
      if (!Number.isInteger(index) || index < 0) return null;
      return Array.from(cache.keys())[index] ?? null;
    },
    removeItem(key: string) {
      const normalizedKey = String(key);
      cache.delete(normalizedKey);
      const scheduled = scheduledWrites.get(normalizedKey);
      if (scheduled) clearTimeout(scheduled.timer);
      scheduledWrites.delete(normalizedKey);
      enqueueOperation({ type: "delete", key: normalizedKey });
    },
    setItem(key: string, value: string) {
      const normalizedKey = String(key);
      const normalizedValue = String(value);
      cache.set(normalizedKey, normalizedValue);
      scheduleWrite(normalizedKey, { type: "put", key: normalizedKey, value: normalizedValue });
    },
  };

  try {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      enumerable: true,
      value: shim,
    });
  } catch (error) {
    db.close();
    throw new Error(`Could not activate the local database storage adapter: ${String(error)}`);
  }

  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch (error) {
    console.warn("Persistent storage permission was not granted:", error);
  }
}
