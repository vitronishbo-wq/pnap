import type { OfflineOperationSyncRecord } from '../types/pnap';

export const OFFLINE_QUEUE_IDB_NAME = 'pnap_offline_queue_db_v1';
export const OFFLINE_QUEUE_IDB_VERSION = 1;
export const OFFLINE_QUEUE_IDB_STORE = 'uid_queues';
export const OFFLINE_QUEUE_LEASE_STORE = 'sync_leases';
export const OFFLINE_SYNC_LOCK_PREFIX = 'pnap_offline_sync_lock::';
export const DEFAULT_CROSS_TAB_LEASE_TTL_MS = 60_000;

interface StoredUidQueueEnvelope {
  uid: string;
  schemaVersion: 1;
  updatedAt: string;
  records: OfflineOperationSyncRecord[];
}

interface StoredSyncLease {
  uid: string;
  ownerId: string;
  expiresAtMs: number;
}

export interface OfflineQueueAsyncStorageAdapter {
  readonly backendKind: 'INDEXED_DB' | 'MEMORY' | 'CUSTOM';
  getUidQueue(uid: string): Promise<OfflineOperationSyncRecord[] | null>;
  setUidQueue(uid: string, records: OfflineOperationSyncRecord[]): Promise<void>;
  deleteUidQueue(uid: string): Promise<void>;
  acquireLease?(uid: string, ownerId: string, ttlMs: number, nowMs?: number): Promise<boolean>;
  releaseLease?(uid: string, ownerId: string): Promise<void>;
}

export interface LockManagerLike {
  request<T>(
    name: string,
    options: { ifAvailable?: boolean },
    callback: (lock: unknown | null) => Promise<T>
  ): Promise<T>;
}

function getWindowIndexedDbFactory(): IDBFactory | null {
  try {
    if (typeof window !== 'undefined' && window.indexedDB) {
      return window.indexedDB;
    }
  } catch {
    // Blocked by browser security policy / restricted private context
  }
  return null;
}

function openOfflineQueueDatabase(idbFactory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = idbFactory.open(OFFLINE_QUEUE_IDB_NAME, OFFLINE_QUEUE_IDB_VERSION);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('INDEXEDDB_OPEN_FAILED'));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(OFFLINE_QUEUE_IDB_STORE)) {
        db.createObjectStore(OFFLINE_QUEUE_IDB_STORE, { keyPath: 'uid' });
      }
      if (!db.objectStoreNames.contains(OFFLINE_QUEUE_LEASE_STORE)) {
        db.createObjectStore(OFFLINE_QUEUE_LEASE_STORE, { keyPath: 'uid' });
      }
    };

    request.onblocked = () => {
      reject(new Error('INDEXEDDB_BLOCKED'));
    };

    request.onerror = () => {
      reject(request.error || new Error('INDEXEDDB_OPEN_ERROR'));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };
  });
}

export function createIndexedDbOfflineQueueAdapter(): OfflineQueueAsyncStorageAdapter | null {
  const idbFactory = getWindowIndexedDbFactory();
  if (!idbFactory) {
    return null;
  }

  let dbPromise: Promise<IDBDatabase> | null = null;
  const getDb = async (): Promise<IDBDatabase> => {
    if (!dbPromise) {
      dbPromise = openOfflineQueueDatabase(idbFactory).catch((err) => {
        dbPromise = null;
        throw err;
      });
    }
    const db = await dbPromise;
    return db;
  };

  return {
    backendKind: 'INDEXED_DB',

    async getUidQueue(uid: string): Promise<OfflineOperationSyncRecord[] | null> {
      const normalized = uid.trim();
      if (!normalized) return null;
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(OFFLINE_QUEUE_IDB_STORE, 'readonly');
        const store = tx.objectStore(OFFLINE_QUEUE_IDB_STORE);
        const req = store.get(normalized);

        req.onerror = () => reject(req.error || new Error('INDEXEDDB_READ_ERROR'));
        tx.onerror = () => reject(tx.error || new Error('INDEXEDDB_TX_READ_ERROR'));
        req.onsuccess = () => {
          const raw = req.result as StoredUidQueueEnvelope | undefined;
          if (!raw) {
            resolve(null);
            return;
          }
          if (!Array.isArray(raw.records)) {
            reject(new Error('INDEXEDDB_CORRUPT_ENVELOPE'));
            return;
          }
          resolve(raw.records);
        };
      });
    },

    async setUidQueue(uid: string, records: OfflineOperationSyncRecord[]): Promise<void> {
      const normalized = uid.trim();
      if (!normalized) return;
      const db = await getDb();
      const envelope: StoredUidQueueEnvelope = {
        uid: normalized,
        schemaVersion: 1,
        updatedAt: new Date().toISOString(),
        records
      };
      return new Promise((resolve, reject) => {
        const tx = db.transaction(OFFLINE_QUEUE_IDB_STORE, 'readwrite');
        const store = tx.objectStore(OFFLINE_QUEUE_IDB_STORE);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('INDEXEDDB_WRITE_ERROR'));
        tx.onabort = () => reject(tx.error || new Error('INDEXEDDB_WRITE_ABORTED'));
        store.put(envelope);
      });
    },

    async deleteUidQueue(uid: string): Promise<void> {
      const normalized = uid.trim();
      if (!normalized) return;
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(OFFLINE_QUEUE_IDB_STORE, 'readwrite');
        const store = tx.objectStore(OFFLINE_QUEUE_IDB_STORE);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('INDEXEDDB_DELETE_ERROR'));
        tx.onabort = () => reject(tx.error || new Error('INDEXEDDB_DELETE_ABORTED'));
        store.delete(normalized);
      });
    },

    async acquireLease(
      uid: string,
      ownerId: string,
      ttlMs: number,
      nowMs: number = Date.now()
    ): Promise<boolean> {
      const normalized = uid.trim();
      if (!normalized || !ownerId) return false;
      const db = await getDb();
      return new Promise((resolve, reject) => {
        let acquired = false;
        const tx = db.transaction(OFFLINE_QUEUE_LEASE_STORE, 'readwrite');
        const store = tx.objectStore(OFFLINE_QUEUE_LEASE_STORE);
        const getReq = store.get(normalized);
        getReq.onsuccess = () => {
          const existing = getReq.result as StoredSyncLease | undefined;
          if (!existing || existing.expiresAtMs <= nowMs || existing.ownerId === ownerId) {
            acquired = true;
            const nextLease: StoredSyncLease = {
              uid: normalized,
              ownerId,
              expiresAtMs: nowMs + Math.max(1000, ttlMs)
            };
            store.put(nextLease);
          }
        };
        getReq.onerror = () => reject(getReq.error || new Error('INDEXEDDB_LEASE_READ_ERROR'));
        tx.oncomplete = () => resolve(acquired);
        tx.onerror = () => reject(tx.error || new Error('INDEXEDDB_LEASE_TX_ERROR'));
        tx.onabort = () => reject(tx.error || new Error('INDEXEDDB_LEASE_TX_ABORTED'));
      });
    },

    async releaseLease(uid: string, ownerId: string): Promise<void> {
      const normalized = uid.trim();
      if (!normalized || !ownerId) return;
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(OFFLINE_QUEUE_LEASE_STORE, 'readwrite');
        const store = tx.objectStore(OFFLINE_QUEUE_LEASE_STORE);
        const getReq = store.get(normalized);
        getReq.onsuccess = () => {
          const existing = getReq.result as StoredSyncLease | undefined;
          if (existing && existing.ownerId === ownerId) {
            store.delete(normalized);
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('INDEXEDDB_LEASE_RELEASE_ERROR'));
        tx.onabort = () => reject(tx.error || new Error('INDEXEDDB_LEASE_RELEASE_ABORTED'));
      });
    }
  };
}

export function createMemoryAsyncOfflineQueueAdapter(options?: {
  failReads?: boolean;
  failWrites?: boolean;
  sharedQueues?: Map<string, OfflineOperationSyncRecord[]>;
  sharedLeases?: Map<string, StoredSyncLease>;
}): {
  adapter: OfflineQueueAsyncStorageAdapter;
  queues: Map<string, OfflineOperationSyncRecord[]>;
  leases: Map<string, StoredSyncLease>;
} {
  const queues = options?.sharedQueues ?? new Map<string, OfflineOperationSyncRecord[]>();
  const leases = options?.sharedLeases ?? new Map<string, StoredSyncLease>();

  return {
    queues,
    leases,
    adapter: {
      backendKind: 'MEMORY',
      async getUidQueue(uid: string): Promise<OfflineOperationSyncRecord[] | null> {
        if (options?.failReads) {
          throw new Error('SIMULATED_INDEXEDDB_READ_FAILURE');
        }
        const normalized = uid.trim();
        const stored = queues.get(normalized);
        return stored ? JSON.parse(JSON.stringify(stored)) : null;
      },
      async setUidQueue(uid: string, records: OfflineOperationSyncRecord[]): Promise<void> {
        if (options?.failWrites) {
          throw new Error('SIMULATED_INDEXEDDB_WRITE_FAILURE');
        }
        const normalized = uid.trim();
        queues.set(normalized, JSON.parse(JSON.stringify(records)));
      },
      async deleteUidQueue(uid: string): Promise<void> {
        if (options?.failWrites) {
          throw new Error('SIMULATED_INDEXEDDB_DELETE_FAILURE');
        }
        queues.delete(uid.trim());
      },
      async acquireLease(
        uid: string,
        ownerId: string,
        ttlMs: number,
        nowMs: number = Date.now()
      ): Promise<boolean> {
        const normalized = uid.trim();
        const existing = leases.get(normalized);
        if (!existing || existing.expiresAtMs <= nowMs || existing.ownerId === ownerId) {
          leases.set(normalized, {
            uid: normalized,
            ownerId,
            expiresAtMs: nowMs + Math.max(1000, ttlMs)
          });
          return true;
        }
        return false;
      },
      async releaseLease(uid: string, ownerId: string): Promise<void> {
        const normalized = uid.trim();
        const existing = leases.get(normalized);
        if (existing && existing.ownerId === ownerId) {
          leases.delete(normalized);
        }
      }
    }
  };
}

const inProcessFallbackLocks = new Set<string>();

export async function runWithCrossTabUidSyncLock<T>(
  params: {
    uid: string;
    ownerId: string;
    ttlMs?: number;
    nowMs?: () => number;
    navigatorLocks?: LockManagerLike | null;
    leaseAdapter?: Pick<OfflineQueueAsyncStorageAdapter, 'acquireLease' | 'releaseLease'> | null;
  },
  task: () => Promise<T>
): Promise<{ acquired: true; mechanism: 'WEB_LOCKS' | 'INDEXEDDB_LEASE' | 'MEMORY_MUTEX'; result: T } | { acquired: false; mechanism: 'WEB_LOCKS' | 'INDEXEDDB_LEASE' | 'MEMORY_MUTEX' }> {
  const uid = params.uid.trim();
  const lockName = `${OFFLINE_SYNC_LOCK_PREFIX}${uid}`;
  const ttlMs = params.ttlMs ?? DEFAULT_CROSS_TAB_LEASE_TTL_MS;
  const nowFn = params.nowMs ?? (() => Date.now());

  const resolvedNavLocks: LockManagerLike | null =
    params.navigatorLocks !== undefined
      ? params.navigatorLocks
      : typeof navigator !== 'undefined' &&
        navigator.locks &&
        typeof navigator.locks.request === 'function'
      ? (navigator.locks as unknown as LockManagerLike)
      : null;

  if (resolvedNavLocks) {
    return resolvedNavLocks.request(lockName, { ifAvailable: true }, async (lock) => {
      if (!lock) {
        return { acquired: false, mechanism: 'WEB_LOCKS' };
      }
      const result = await task();
      return { acquired: true, mechanism: 'WEB_LOCKS', result };
    });
  }

  if (params.leaseAdapter?.acquireLease) {
    const acquired = await params.leaseAdapter.acquireLease(
      uid,
      params.ownerId,
      ttlMs,
      nowFn()
    );
    if (!acquired) {
      return { acquired: false, mechanism: 'INDEXEDDB_LEASE' };
    }
    try {
      const result = await task();
      return { acquired: true, mechanism: 'INDEXEDDB_LEASE', result };
    } finally {
      if (params.leaseAdapter.releaseLease) {
        await params.leaseAdapter.releaseLease(uid, params.ownerId).catch(() => {});
      }
    }
  }

  if (inProcessFallbackLocks.has(lockName)) {
    return { acquired: false, mechanism: 'MEMORY_MUTEX' };
  }
  inProcessFallbackLocks.add(lockName);
  try {
    const result = await task();
    return { acquired: true, mechanism: 'MEMORY_MUTEX', result };
  } finally {
    inProcessFallbackLocks.delete(lockName);
  }
}
