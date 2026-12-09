/**
 * Workspace bootstrap: migrate once, then dual-write helpers for existing sync APIs.
 */
import { openWorkspaceDb } from './database';
import { migrateLocalStorageToWorkspace, type MigrationResult } from './migrate';
import type { WorkspaceSetRecord } from './schema';
import {
  replaceAllSets,
  replaceFavourites,
  replaceMyLists,
  replaceRecent,
  replaceRecentLetters,
} from './repositories/workspace-data';

let bootPromise: Promise<MigrationResult> | null = null;
let ready = false;

export function isWorkspaceReady(): boolean {
  return ready;
}

/** Idempotent — safe to call from every island hydrate. */
export function ensureWorkspace(): Promise<MigrationResult> {
  if (!bootPromise) {
    bootPromise = (async () => {
      await openWorkspaceDb();
      const result = await migrateLocalStorageToWorkspace();
      ready = result.ok;
      return result;
    })().catch((e) => {
      bootPromise = null;
      ready = false;
      return {
        ok: false,
        alreadyDone: false,
        backend: 'unavailable' as const,
        counts: { sets: 0, mylists: 0, favourites: 0, recent: 0, recentLetters: 0 },
        errors: [e instanceof Error ? e.message : String(e)],
      };
    });
  }
  return bootPromise;
}

/** Persist worship sets bag into IndexedDB (fire-and-forget from sync writers). */
export function persistSetsBag(store: {
  activeId?: string;
  sets: Array<{ id: string; updatedAt?: string | number; createdAt?: string | number } & Record<string, unknown>>;
}): void {
  void ensureWorkspace().then(async () => {
    const records: WorkspaceSetRecord[] = store.sets.map((s) => {
      const updatedAt =
        typeof s.updatedAt === 'number'
          ? s.updatedAt
          : typeof s.updatedAt === 'string'
            ? Date.parse(s.updatedAt) || Date.now()
            : Date.now();
      const createdAt =
        typeof s.createdAt === 'number'
          ? s.createdAt
          : typeof s.createdAt === 'string'
            ? Date.parse(s.createdAt) || updatedAt
            : updatedAt;
      return { id: s.id, data: s, updatedAt, createdAt };
    });
    await replaceAllSets({
      ...(store.activeId ? { activeId: store.activeId } : {}),
      sets: records,
    });
  });
}

export function persistMyLists(lists: unknown[]): void {
  void ensureWorkspace().then(async () => {
    const rows = lists.filter(
      (x): x is {
        id: string;
        title: string;
        description?: string;
        songIds: string[];
        createdAt: number;
        updatedAt: number;
      } => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string',
    );
    await replaceMyLists(rows);
  });
}

export function persistFavourites(
  items: Array<{ id: string; title: string; lang: string; badge: string }>,
): void {
  void ensureWorkspace().then(async () => {
    const now = Date.now();
    await replaceFavourites(items.map((f) => ({ ...f, updatedAt: now })));
  });
}

export function persistRecent(
  items: Array<{ id: string; title: string; lang: string; badge: string; at: string }>,
): void {
  void ensureWorkspace().then(async () => {
    await replaceRecent(items);
  });
}

export function persistRecentLetters(
  items: Array<{ script: string; letter: string; at: string }>,
): void {
  void ensureWorkspace().then(async () => {
    await replaceRecentLetters(
      items.map((r) => ({
        key: `${r.script}::${r.letter}`,
        script: r.script,
        letter: r.letter,
        at: r.at,
      })),
    );
  });
}

/** Test reset */
export function resetWorkspaceBootstrap(): void {
  bootPromise = null;
  ready = false;
}
