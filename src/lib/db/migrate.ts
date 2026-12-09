/**
 * Idempotent LocalStorage → IndexedDB workspace migration.
 * Never clears LocalStorage — originals remain until a later cleanup phase.
 */
import { getMeta, setMeta } from './database';
import {
  META_KEYS,
  MIGRATION_VERSION,
  type FavouriteRecord,
  type RecentLetterRecord,
  type RecentSongRecord,
  type WorkspaceListRecord,
  type WorkspaceSetRecord,
} from './schema';
import {
  replaceAllSets,
  replaceFavourites,
  replaceMyLists,
  replaceRecent,
  replaceRecentLetters,
} from './repositories/workspace-data';

export type MigrationResult = {
  ok: boolean;
  alreadyDone: boolean;
  backend: 'idb' | 'memory' | 'unavailable';
  counts: {
    sets: number;
    mylists: number;
    favourites: number;
    recent: number;
    recentLetters: number;
  };
  errors: string[];
};

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readLs(key: string): unknown {
  if (typeof localStorage === 'undefined') return null;
  try {
    return parseJson(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function asSetRecords(raw: unknown): { activeId?: string; sets: WorkspaceSetRecord[] } {
  if (!raw || typeof raw !== 'object') return { sets: [] };
  const bag = raw as { activeId?: string; sets?: unknown[] };
  const sets: WorkspaceSetRecord[] = [];
  if (!Array.isArray(bag.sets)) return { sets };
  for (const item of bag.sets) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const id = typeof s.id === 'string' ? s.id : null;
    if (!id) continue;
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
    sets.push({ id, data: item, updatedAt, createdAt });
  }
  return {
    ...(typeof bag.activeId === 'string' ? { activeId: bag.activeId } : {}),
    sets,
  };
}

function asLists(raw: unknown): WorkspaceListRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: WorkspaceListRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const l = item as Record<string, unknown>;
    if (typeof l.id !== 'string' || typeof l.title !== 'string') continue;
    if (!Array.isArray(l.songIds)) continue;
    out.push({
      id: l.id,
      title: l.title,
      ...(typeof l.description === 'string' ? { description: l.description } : {}),
      songIds: l.songIds.filter((x): x is string => typeof x === 'string'),
      createdAt: typeof l.createdAt === 'number' ? l.createdAt : Date.now(),
      updatedAt: typeof l.updatedAt === 'number' ? l.updatedAt : Date.now(),
    });
  }
  return out;
}

function asFavs(raw: unknown): FavouriteRecord[] {
  if (!raw || typeof raw !== 'object') return [];
  const items = (raw as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  const out: FavouriteRecord[] = [];
  const now = Date.now();
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    if (typeof f.id !== 'string') continue;
    out.push({
      id: f.id,
      title: typeof f.title === 'string' ? f.title : f.id,
      lang: typeof f.lang === 'string' ? f.lang : '',
      badge: typeof f.badge === 'string' ? f.badge : '',
      updatedAt: now,
    });
  }
  return out;
}

function asRecent(raw: unknown): RecentSongRecord[] {
  if (!raw || typeof raw !== 'object') return [];
  const items = (raw as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  const out: RecentSongRecord[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string') continue;
    out.push({
      id: r.id,
      title: typeof r.title === 'string' ? r.title : r.id,
      lang: typeof r.lang === 'string' ? r.lang : '',
      badge: typeof r.badge === 'string' ? r.badge : '',
      at: typeof r.at === 'string' ? r.at : new Date().toISOString(),
    });
  }
  return out;
}

function asRecentLetters(raw: unknown): RecentLetterRecord[] {
  if (!raw || typeof raw !== 'object') return [];
  const items = (raw as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  const out: RecentLetterRecord[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.script !== 'string' || typeof r.letter !== 'string') continue;
    out.push({
      key: `${r.script}::${r.letter}`,
      script: r.script,
      letter: r.letter,
      at: typeof r.at === 'string' ? r.at : new Date().toISOString(),
    });
  }
  return out;
}

export async function migrateLocalStorageToWorkspace(
  opts: { force?: boolean } = {},
): Promise<MigrationResult> {
  const errors: string[] = [];
  const empty = {
    sets: 0,
    mylists: 0,
    favourites: 0,
    recent: 0,
    recentLetters: 0,
  };

  try {
    const existing = await getMeta<number>(META_KEYS.migrationVersion);
    if (!opts.force && existing != null && existing >= MIGRATION_VERSION) {
      return {
        ok: true,
        alreadyDone: true,
        backend: typeof indexedDB !== 'undefined' ? 'idb' : 'memory',
        counts: empty,
        errors,
      };
    }
  } catch (e) {
    errors.push(`meta-read: ${e instanceof Error ? e.message : String(e)}`);
  }

  const setsBag = asSetRecords(readLs('stuti:sets:v2'));
  const lists = asLists(readLs('stuti:mylists:v1'));
  const favs = asFavs(readLs('stuti:favs'));
  const recent = asRecent(readLs('stuti:recent'));
  const letters = asRecentLetters(readLs('stuti:recentLetters'));

  try {
    await replaceAllSets(setsBag);
    await replaceMyLists(lists);
    await replaceFavourites(favs);
    await replaceRecent(recent);
    await replaceRecentLetters(letters);
    await setMeta(META_KEYS.migrationVersion, MIGRATION_VERSION);
    await setMeta(META_KEYS.migrationCompletedAt, new Date().toISOString());
    await setMeta(META_KEYS.schemaNote, 'local-first workspace v1');
  } catch (e) {
    errors.push(`write: ${e instanceof Error ? e.message : String(e)}`);
    return {
      ok: false,
      alreadyDone: false,
      backend: typeof indexedDB !== 'undefined' ? 'idb' : 'memory',
      counts: {
        sets: setsBag.sets.length,
        mylists: lists.length,
        favourites: favs.length,
        recent: recent.length,
        recentLetters: letters.length,
      },
      errors,
    };
  }

  return {
    ok: true,
    alreadyDone: false,
    backend: typeof indexedDB !== 'undefined' ? 'idb' : 'memory',
    counts: {
      sets: setsBag.sets.length,
      mylists: lists.length,
      favourites: favs.length,
      recent: recent.length,
      recentLetters: letters.length,
    },
    errors,
  };
}
