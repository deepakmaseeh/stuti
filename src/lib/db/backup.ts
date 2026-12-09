/**
 * Versioned workspace backup / restore (browser-only).
 * v1: legacy localStorage envelope from storage.exportUserData
 * v2: adds explicit workspace stores + schema version
 */
import { listQueuedReports, enqueueReport, type MistakeReport } from '../report-queue';
import { applyPrefs } from '../prefs';
import { clearWorkspaceStores, getMeta, setMeta } from './database';
import { META_KEYS, MIGRATION_VERSION, type WorkspaceSetRecord } from './schema';
import {
  loadAllSets,
  loadAssets,
  loadFavourites,
  loadMyLists,
  loadRecent,
  loadRecentLetters,
  loadThemes,
  replaceAllSets,
  replaceAssets,
  replaceFavourites,
  replaceMyLists,
  replaceRecent,
  replaceRecentLetters,
  replaceThemes,
} from './repositories/workspace-data';

export const BACKUP_APP = 'stuti';
export const BACKUP_V2 = 2 as const;

export type WorkspaceBackupV2 = {
  app: typeof BACKUP_APP;
  v: typeof BACKUP_V2;
  exportedAt: string;
  migrationVersion: number;
  /** Small prefs + UI keys still in localStorage */
  local: Record<string, unknown>;
  workspace: {
    sets: { activeId?: string; sets: unknown[] };
    mylists: unknown[];
    favourites: unknown[];
    recent: unknown[];
    recentLetters: unknown[];
    themes: unknown[];
    assets: unknown[];
  };
  reportQueue?: unknown[];
};

export type BackupPreview = {
  version: number;
  exportedAt?: string;
  localKeys: number;
  sets: number;
  mylists: number;
  favourites: number;
  recent: number;
  themes: number;
  assets: number;
  reports: number;
  compatible: boolean;
  reason?: string;
};

export type ImportWorkspaceResult =
  | { ok: true; keys: number; reports: number; workspace: boolean }
  | { ok: false; reason: 'invalid' | 'empty' | 'incompatible' };

function collectLocalStorage(): Record<string, unknown> {
  const local: Record<string, unknown> = {};
  if (typeof localStorage === 'undefined') return local;
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('stuti:')) continue;
      const raw = localStorage.getItem(k);
      if (raw == null) continue;
      try {
        local[k] = JSON.parse(raw);
      } catch {
        local[k] = raw;
      }
    }
  } catch {
    /* ignore */
  }
  return local;
}

function toSetRecords(rawSets: unknown[], activeId?: string): {
  activeId?: string;
  sets: WorkspaceSetRecord[];
} {
  const sets: WorkspaceSetRecord[] = [];
  for (const item of rawSets) {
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
  return { ...(activeId ? { activeId } : {}), sets };
}

export async function exportWorkspaceBackup(): Promise<string> {
  const setsBag = await loadAllSets();
  const payload: WorkspaceBackupV2 = {
    app: BACKUP_APP,
    v: BACKUP_V2,
    exportedAt: new Date().toISOString(),
    migrationVersion: (await getMeta<number>(META_KEYS.migrationVersion)) ?? MIGRATION_VERSION,
    local: collectLocalStorage(),
    workspace: {
      sets: {
        ...(setsBag.activeId ? { activeId: setsBag.activeId } : {}),
        sets: setsBag.sets.map((s) => s.data),
      },
      mylists: await loadMyLists(),
      favourites: await loadFavourites(),
      recent: await loadRecent(),
      recentLetters: await loadRecentLetters(),
      themes: await loadThemes(),
      assets: await loadAssets(),
    },
  };
  try {
    payload.reportQueue = await listQueuedReports();
  } catch {
    payload.reportQueue = [];
  }
  return JSON.stringify(payload, null, 2);
}

export function previewBackup(raw: string): BackupPreview {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      version: 0,
      localKeys: 0,
      sets: 0,
      mylists: 0,
      favourites: 0,
      recent: 0,
      themes: 0,
      assets: 0,
      reports: 0,
      compatible: false,
      reason: 'invalid',
    };
  }
  if (!parsed || typeof parsed !== 'object') {
    return {
      version: 0,
      localKeys: 0,
      sets: 0,
      mylists: 0,
      favourites: 0,
      recent: 0,
      themes: 0,
      assets: 0,
      reports: 0,
      compatible: false,
      reason: 'invalid',
    };
  }
  const obj = parsed as Record<string, unknown>;
  const version = typeof obj.v === 'number' ? obj.v : obj.local ? 1 : 0;

  if (version > BACKUP_V2) {
    return {
      version,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
      localKeys: 0,
      sets: 0,
      mylists: 0,
      favourites: 0,
      recent: 0,
      themes: 0,
      assets: 0,
      reports: 0,
      compatible: false,
      reason: 'incompatible',
    };
  }

  let local: Record<string, unknown> = {};
  if (obj.local && typeof obj.local === 'object') local = obj.local as Record<string, unknown>;
  else {
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith('stuti:')) local[k] = v;
    }
  }

  const ws = obj.workspace as WorkspaceBackupV2['workspace'] | undefined;
  const setsCount = Array.isArray(ws?.sets?.sets)
    ? ws!.sets.sets.length
    : Array.isArray((local['stuti:sets:v2'] as { sets?: unknown[] } | undefined)?.sets)
      ? ((local['stuti:sets:v2'] as { sets: unknown[] }).sets.length)
      : 0;
  const mylistsCount = Array.isArray(ws?.mylists)
    ? ws!.mylists.length
    : Array.isArray(local['stuti:mylists:v1'])
      ? (local['stuti:mylists:v1'] as unknown[]).length
      : 0;
  const favCount = Array.isArray(ws?.favourites)
    ? ws!.favourites.length
    : Array.isArray((local['stuti:favs'] as { items?: unknown[] } | undefined)?.items)
      ? ((local['stuti:favs'] as { items: unknown[] }).items.length)
      : 0;
  const recentCount = Array.isArray(ws?.recent)
    ? ws!.recent.length
    : Array.isArray((local['stuti:recent'] as { items?: unknown[] } | undefined)?.items)
      ? ((local['stuti:recent'] as { items: unknown[] }).items.length)
      : 0;

  const reports = Array.isArray(obj.reportQueue) ? obj.reportQueue.length : 0;
  const empty =
    Object.keys(local).length === 0 &&
    setsCount === 0 &&
    mylistsCount === 0 &&
    favCount === 0 &&
    reports === 0;

  return {
    version: version || 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
    localKeys: Object.keys(local).filter((k) => k.startsWith('stuti:')).length,
    sets: setsCount,
    mylists: mylistsCount,
    favourites: favCount,
    recent: recentCount,
    themes: Array.isArray(ws?.themes) ? ws!.themes.length : 0,
    assets: Array.isArray(ws?.assets) ? ws!.assets.length : 0,
    reports,
    compatible: !empty,
    reason: empty ? 'empty' : undefined,
  };
}

async function restoreLocalKeys(local: Record<string, unknown>): Promise<number> {
  if (typeof localStorage === 'undefined') return 0;
  const keys = Object.keys(local).filter((k) => k.startsWith('stuti:'));
  for (const k of keys) {
    const v = local[k];
    localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  return keys.length;
}

async function restoreReports(rows: unknown[]): Promise<number> {
  let reports = 0;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as { id?: string };
    if (!r.id) continue;
    await enqueueReport(row as MistakeReport);
    reports++;
  }
  return reports;
}

export async function importWorkspaceBackup(raw: string): Promise<ImportWorkspaceResult> {
  const preview = previewBackup(raw);
  if (!preview.compatible) {
    return { ok: false, reason: (preview.reason as 'invalid' | 'empty' | 'incompatible') || 'invalid' };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { ok: false, reason: 'invalid' };
  }

  let local: Record<string, unknown> = {};
  if (parsed.local && typeof parsed.local === 'object') {
    local = parsed.local as Record<string, unknown>;
  } else {
    for (const [k, v] of Object.entries(parsed)) {
      if (k.startsWith('stuti:')) local[k] = v;
    }
  }

  let keys = 0;
  try {
    keys = await restoreLocalKeys(local);
  } catch {
    return { ok: false, reason: 'invalid' };
  }

  let workspace = false;
  const ws = parsed.workspace as WorkspaceBackupV2['workspace'] | undefined;
  try {
    if (ws && typeof ws === 'object') {
      const bag = toSetRecords(
        Array.isArray(ws.sets?.sets) ? ws.sets.sets : [],
        typeof ws.sets?.activeId === 'string' ? ws.sets.activeId : undefined,
      );
      await clearWorkspaceStores();
      await replaceAllSets(bag);
      await replaceMyLists(
        (Array.isArray(ws.mylists) ? ws.mylists : []).filter(
          (x): x is import('./schema').WorkspaceListRecord =>
            !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string',
        ),
      );
      await replaceFavourites(
        (Array.isArray(ws.favourites) ? ws.favourites : []).filter(
          (x): x is import('./schema').FavouriteRecord =>
            !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string',
        ),
      );
      await replaceRecent(
        (Array.isArray(ws.recent) ? ws.recent : []).filter(
          (x): x is import('./schema').RecentSongRecord =>
            !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string',
        ),
      );
      await replaceRecentLetters(
        (Array.isArray(ws.recentLetters) ? ws.recentLetters : []).filter(
          (x): x is import('./schema').RecentLetterRecord =>
            !!x && typeof x === 'object' && typeof (x as { key?: unknown }).key === 'string',
        ),
      );
      await replaceThemes(
        (Array.isArray(ws.themes) ? ws.themes : []).filter(
          (x): x is import('./schema').SlideThemeRecord =>
            !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string',
        ),
      );
      await replaceAssets(
        (Array.isArray(ws.assets) ? ws.assets : []).filter(
          (x): x is import('./schema').LocalAssetRecord =>
            !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string',
        ),
      );
      await setMeta(META_KEYS.migrationVersion, MIGRATION_VERSION);
      await setMeta(META_KEYS.migrationCompletedAt, new Date().toISOString());
      workspace = true;
    } else {
      // v1: hydrate workspace from restored localStorage keys
      const { migrateLocalStorageToWorkspace } = await import('./migrate');
      await migrateLocalStorageToWorkspace({ force: true });
      workspace = true;
    }
  } catch {
    /* local keys still restored */
  }

  let reports = 0;
  if (Array.isArray(parsed.reportQueue) && parsed.reportQueue.length) {
    try {
      reports = await restoreReports(parsed.reportQueue);
    } catch {
      /* IDB reports unavailable */
    }
  }

  try {
    applyPrefs();
    dispatchEvent(new Event('stuti:prefs'));
    dispatchEvent(new Event('stuti:set-changed'));
    dispatchEvent(new CustomEvent('stuti:mylists:changed'));
  } catch {
    /* SSR */
  }

  return { ok: true, keys, reports, workspace };
}
