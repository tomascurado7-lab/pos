const DB_NAME = 'pos_universal_offline_v1';
const DB_VERSION = 1;

export interface OfflineSaleEntry {
  clientOperationId: string;
  orgId: string;
  payload: Record<string, unknown>;
  createdAtIso: string;
  status: 'pending' | 'syncing' | 'synced' | 'conflict';
  errorMessage?: string;
}

export interface SyncLogEntry {
  id: string;
  orgId: string;
  message: string;
  status: 'ok' | 'warning' | 'error';
  createdAtIso: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('product_cache')) {
        db.createObjectStore('product_cache', { keyPath: 'orgId' });
      }
      if (!db.objectStoreNames.contains('offline_sales')) {
        const store = db.createObjectStore('offline_sales', { keyPath: 'clientOperationId' });
        store.createIndex('orgId', 'orgId', { unique: false });
      }
      if (!db.objectStoreNames.contains('sync_log')) {
        db.createObjectStore('sync_log', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function cacheProductsOffline(orgId: string, products: unknown[]): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('product_cache', 'readwrite');
      tx.objectStore('product_cache').put({ orgId, products, updatedAtIso: new Date().toISOString() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Falha ao atualizar cache offline de produtos:', err);
  }
}

export async function getCachedProductsOffline(orgId: string): Promise<unknown[]> {
  try {
    const db = await openDb();
    return await new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction('product_cache', 'readonly');
      const req = tx.objectStore('product_cache').get(orgId);
      req.onsuccess = () => resolve((req.result?.products as unknown[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function enqueueOfflineSale(entry: OfflineSaleEntry): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('offline_sales', 'readwrite');
    tx.objectStore('offline_sales').put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOfflineSales(orgId: string): Promise<OfflineSaleEntry[]> {
  try {
    const db = await openDb();
    return await new Promise<OfflineSaleEntry[]>((resolve, reject) => {
      const tx = db.transaction('offline_sales', 'readonly');
      const idx = tx.objectStore('offline_sales').index('orgId');
      const req = idx.getAll(orgId);
      req.onsuccess = () => resolve((req.result as OfflineSaleEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function updateOfflineSaleStatus(
  clientOperationId: string,
  status: OfflineSaleEntry['status'],
  errorMessage?: string,
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('offline_sales', 'readwrite');
    const store = tx.objectStore('offline_sales');
    const req = store.get(clientOperationId);
    req.onsuccess = () => {
      if (req.result) {
        store.put({ ...req.result, status, errorMessage });
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function removeOfflineSale(clientOperationId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('offline_sales', 'readwrite');
    tx.objectStore('offline_sales').delete(clientOperationId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function appendSyncLog(entry: Omit<SyncLogEntry, 'id' | 'createdAtIso'>): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('sync_log', 'readwrite');
      tx.objectStore('sync_log').put({
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAtIso: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // non-fatal
  }
}

export async function listSyncLogs(orgId: string): Promise<SyncLogEntry[]> {
  try {
    const db = await openDb();
    return await new Promise<SyncLogEntry[]>((resolve, reject) => {
      const tx = db.transaction('sync_log', 'readonly');
      const req = tx.objectStore('sync_log').getAll();
      req.onsuccess = () => {
        const rows = ((req.result as SyncLogEntry[]) || []).filter((r) => r.orgId === orgId);
        rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
        resolve(rows.slice(0, 40));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}
