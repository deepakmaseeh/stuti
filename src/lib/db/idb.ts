/**
 * Promise helpers around IndexedDB + an in-memory backend for tests / blocked IDB.
 */

export type KvStore = {
  get<T>(key: IDBValidKey): Promise<T | undefined>;
  put(value: unknown, key?: IDBValidKey): Promise<void>;
  delete(key: IDBValidKey): Promise<void>;
  clear(): Promise<void>;
  getAll<T>(): Promise<T[]>;
  count(): Promise<number>;
};

export type DbBackend = {
  kind: 'idb' | 'memory';
  store(name: string): KvStore;
  /** Batch put in one transaction when possible. */
  putMany(storeName: string, rows: unknown[]): Promise<void>;
  clearStore(storeName: string): Promise<void>;
  close(): void;
};

class MemoryKv implements KvStore {
  private map = new Map<string, unknown>();

  private keyStr(key: IDBValidKey): string {
    return typeof key === 'string' || typeof key === 'number' ? String(key) : JSON.stringify(key);
  }

  async get<T>(key: IDBValidKey): Promise<T | undefined> {
    return this.map.get(this.keyStr(key)) as T | undefined;
  }

  async put(value: unknown, key?: IDBValidKey): Promise<void> {
    let k = key;
    if (k === undefined && value && typeof value === 'object') {
      const o = value as Record<string, unknown>;
      if ('id' in o) k = o.id as IDBValidKey;
      else if ('key' in o) k = o.key as IDBValidKey;
    }
    if (k === undefined) throw new Error('memory put requires key');
    this.map.set(this.keyStr(k), value);
  }

  async delete(key: IDBValidKey): Promise<void> {
    this.map.delete(this.keyStr(key));
  }

  async clear(): Promise<void> {
    this.map.clear();
  }

  async getAll<T>(): Promise<T[]> {
    return [...this.map.values()] as T[];
  }

  async count(): Promise<number> {
    return this.map.size;
  }
}

export class MemoryBackend implements DbBackend {
  kind = 'memory' as const;
  private stores = new Map<string, MemoryKv>();

  constructor(storeNames: string[]) {
    for (const n of storeNames) this.stores.set(n, new MemoryKv());
  }

  store(name: string): KvStore {
    let s = this.stores.get(name);
    if (!s) {
      s = new MemoryKv();
      this.stores.set(name, s);
    }
    return s;
  }

  async putMany(storeName: string, rows: unknown[]): Promise<void> {
    const store = this.store(storeName);
    for (const row of rows) await store.put(row);
  }

  async clearStore(storeName: string): Promise<void> {
    await this.store(storeName).clear();
  }

  close(): void {
    /* no-op */
  }
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('idb request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('idb tx failed'));
    tx.onabort = () => reject(tx.error ?? new Error('idb tx aborted'));
  });
}

class IdbKv implements KvStore {
  constructor(
    private db: IDBDatabase,
    private name: string,
  ) {}

  async get<T>(key: IDBValidKey): Promise<T | undefined> {
    const tx = this.db.transaction(this.name, 'readonly');
    const result = await reqToPromise(tx.objectStore(this.name).get(key));
    await txDone(tx);
    return result as T | undefined;
  }

  async put(value: unknown, key?: IDBValidKey): Promise<void> {
    const tx = this.db.transaction(this.name, 'readwrite');
    const store = tx.objectStore(this.name);
    if (key !== undefined) store.put(value, key);
    else store.put(value);
    await txDone(tx);
  }

  async delete(key: IDBValidKey): Promise<void> {
    const tx = this.db.transaction(this.name, 'readwrite');
    tx.objectStore(this.name).delete(key);
    await txDone(tx);
  }

  async clear(): Promise<void> {
    const tx = this.db.transaction(this.name, 'readwrite');
    tx.objectStore(this.name).clear();
    await txDone(tx);
  }

  async getAll<T>(): Promise<T[]> {
    const tx = this.db.transaction(this.name, 'readonly');
    const result = await reqToPromise(tx.objectStore(this.name).getAll());
    await txDone(tx);
    return (result as T[]) ?? [];
  }

  async count(): Promise<number> {
    const tx = this.db.transaction(this.name, 'readonly');
    const result = await reqToPromise(tx.objectStore(this.name).count());
    await txDone(tx);
    return result;
  }
}

export class IdbBackend implements DbBackend {
  kind = 'idb' as const;

  constructor(private db: IDBDatabase) {}

  store(name: string): KvStore {
    return new IdbKv(this.db, name);
  }

  async putMany(storeName: string, rows: unknown[]): Promise<void> {
    if (!rows.length) return;
    const tx = this.db.transaction(storeName, 'readwrite');
    const os = tx.objectStore(storeName);
    for (const row of rows) os.put(row);
    await txDone(tx);
  }

  async clearStore(storeName: string): Promise<void> {
    const tx = this.db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    await txDone(tx);
  }

  close(): void {
    this.db.close();
  }
}

export type OpenDbOptions = {
  name: string;
  version: number;
  /** Store name → keyPath */
  stores: Record<string, string>;
  forceMemory?: boolean;
};

export async function openBackend(opts: OpenDbOptions): Promise<DbBackend> {
  const names = Object.keys(opts.stores);
  if (opts.forceMemory || typeof indexedDB === 'undefined') {
    return new MemoryBackend(names);
  }
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(opts.name, opts.version);
      req.onupgradeneeded = () => {
        const database = req.result;
        for (const [name, keyPath] of Object.entries(opts.stores)) {
          if (!database.objectStoreNames.contains(name)) {
            database.createObjectStore(name, { keyPath });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('indexedDB.open failed'));
      req.onblocked = () => reject(new Error('indexedDB.open blocked'));
    });
    return new IdbBackend(db);
  } catch {
    return new MemoryBackend(names);
  }
}
