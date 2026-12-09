import { openBackend, type DbBackend } from './idb';
import { STORES, WORKSPACE_DB_NAME, WORKSPACE_DB_VERSION } from './schema';

const STORE_KEYPATHS: Record<string, string> = {
  [STORES.meta]: 'key',
  [STORES.sets]: 'id',
  [STORES.mylists]: 'id',
  [STORES.favourites]: 'id',
  [STORES.recent]: 'id',
  [STORES.recentLetters]: 'key',
  [STORES.themes]: 'id',
  [STORES.assets]: 'id',
};

let backendPromise: Promise<DbBackend> | null = null;
let forcedMemory = false;

/** Test helper — use before any openWorkspaceDb call. */
export function useMemoryWorkspace(): void {
  forcedMemory = true;
  backendPromise = null;
}

/** Test helper — drop cached connection. */
export function resetWorkspaceDb(): void {
  backendPromise = null;
  forcedMemory = false;
}

export async function openWorkspaceDb(): Promise<DbBackend> {
  if (!backendPromise) {
    backendPromise = openBackend({
      name: WORKSPACE_DB_NAME,
      version: WORKSPACE_DB_VERSION,
      stores: STORE_KEYPATHS,
      forceMemory: forcedMemory,
    });
  }
  return backendPromise;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await openWorkspaceDb();
  const row = await db.store(STORES.meta).get<{ key: string; value: T }>(key);
  return row?.value;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await openWorkspaceDb();
  await db.store(STORES.meta).put({ key, value });
}

export async function clearWorkspaceStores(exceptReports = true): Promise<void> {
  void exceptReports;
  const db = await openWorkspaceDb();
  for (const name of Object.values(STORES)) {
    await db.clearStore(name);
  }
}
