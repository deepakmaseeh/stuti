import { openWorkspaceDb, getMeta, setMeta } from '../database';
import {
  STORES,
  type FavouriteRecord,
  type LocalAssetRecord,
  type RecentLetterRecord,
  type RecentSongRecord,
  type SlideThemeRecord,
  type WorkspaceListRecord,
  type WorkspaceSetRecord,
} from '../schema';

const SETS_ACTIVE = 'setsActiveId';
const SETS_ORDER = 'setsOrder';

export async function loadAllSets(): Promise<{
  activeId?: string;
  sets: WorkspaceSetRecord[];
}> {
  const db = await openWorkspaceDb();
  const sets = await db.store(STORES.sets).getAll<WorkspaceSetRecord>();
  const order = (await getMeta<string[]>(SETS_ORDER)) ?? [];
  const activeId = await getMeta<string>(SETS_ACTIVE);
  const byId = new Map(sets.map((s) => [s.id, s]));
  const ordered: WorkspaceSetRecord[] = [];
  for (const id of order) {
    const hit = byId.get(id);
    if (hit) {
      ordered.push(hit);
      byId.delete(id);
    }
  }
  for (const leftover of byId.values()) ordered.push(leftover);
  return { ...(activeId ? { activeId } : {}), sets: ordered };
}

export async function replaceAllSets(input: {
  activeId?: string;
  sets: WorkspaceSetRecord[];
}): Promise<void> {
  const db = await openWorkspaceDb();
  await db.clearStore(STORES.sets);
  if (input.sets.length) await db.putMany(STORES.sets, input.sets);
  await setMeta(SETS_ORDER, input.sets.map((s) => s.id));
  if (input.activeId) await setMeta(SETS_ACTIVE, input.activeId);
  else await db.store(STORES.meta).delete(SETS_ACTIVE);
}

export async function putSet(record: WorkspaceSetRecord): Promise<void> {
  const db = await openWorkspaceDb();
  await db.store(STORES.sets).put(record);
  const order = (await getMeta<string[]>(SETS_ORDER)) ?? [];
  if (!order.includes(record.id)) {
    await setMeta(SETS_ORDER, [record.id, ...order]);
  }
}

export async function deleteSetRecord(id: string): Promise<void> {
  const db = await openWorkspaceDb();
  await db.store(STORES.sets).delete(id);
  const order = ((await getMeta<string[]>(SETS_ORDER)) ?? []).filter((x) => x !== id);
  await setMeta(SETS_ORDER, order);
  const active = await getMeta<string>(SETS_ACTIVE);
  if (active === id) await db.store(STORES.meta).delete(SETS_ACTIVE);
}

export async function loadMyLists(): Promise<WorkspaceListRecord[]> {
  const db = await openWorkspaceDb();
  const rows = await db.store(STORES.mylists).getAll<WorkspaceListRecord>();
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function replaceMyLists(lists: WorkspaceListRecord[]): Promise<void> {
  const db = await openWorkspaceDb();
  await db.clearStore(STORES.mylists);
  if (lists.length) await db.putMany(STORES.mylists, lists);
}

export async function loadFavourites(): Promise<FavouriteRecord[]> {
  const db = await openWorkspaceDb();
  return db.store(STORES.favourites).getAll<FavouriteRecord>();
}

export async function replaceFavourites(items: FavouriteRecord[]): Promise<void> {
  const db = await openWorkspaceDb();
  await db.clearStore(STORES.favourites);
  if (items.length) await db.putMany(STORES.favourites, items);
}

export async function loadRecent(): Promise<RecentSongRecord[]> {
  const db = await openWorkspaceDb();
  const rows = await db.store(STORES.recent).getAll<RecentSongRecord>();
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

export async function replaceRecent(items: RecentSongRecord[]): Promise<void> {
  const db = await openWorkspaceDb();
  await db.clearStore(STORES.recent);
  if (items.length) await db.putMany(STORES.recent, items);
}

export async function loadRecentLetters(): Promise<RecentLetterRecord[]> {
  const db = await openWorkspaceDb();
  const rows = await db.store(STORES.recentLetters).getAll<RecentLetterRecord>();
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

export async function replaceRecentLetters(items: RecentLetterRecord[]): Promise<void> {
  const db = await openWorkspaceDb();
  await db.clearStore(STORES.recentLetters);
  if (items.length) await db.putMany(STORES.recentLetters, items);
}

export async function loadThemes(): Promise<SlideThemeRecord[]> {
  const db = await openWorkspaceDb();
  return db.store(STORES.themes).getAll<SlideThemeRecord>();
}

export async function replaceThemes(items: SlideThemeRecord[]): Promise<void> {
  const db = await openWorkspaceDb();
  await db.clearStore(STORES.themes);
  if (items.length) await db.putMany(STORES.themes, items);
}

export async function putTheme(theme: SlideThemeRecord): Promise<void> {
  const db = await openWorkspaceDb();
  await db.store(STORES.themes).put(theme);
}

export async function deleteTheme(id: string): Promise<void> {
  const db = await openWorkspaceDb();
  await db.store(STORES.themes).delete(id);
}

export async function loadAssets(): Promise<LocalAssetRecord[]> {
  const db = await openWorkspaceDb();
  return db.store(STORES.assets).getAll<LocalAssetRecord>();
}

export async function putAsset(asset: LocalAssetRecord): Promise<void> {
  const db = await openWorkspaceDb();
  await db.store(STORES.assets).put(asset);
}

export async function deleteAsset(id: string): Promise<void> {
  const db = await openWorkspaceDb();
  await db.store(STORES.assets).delete(id);
}

export async function replaceAssets(items: LocalAssetRecord[]): Promise<void> {
  const db = await openWorkspaceDb();
  await db.clearStore(STORES.assets);
  if (items.length) await db.putMany(STORES.assets, items);
}
