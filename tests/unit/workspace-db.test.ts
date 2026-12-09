/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ensureWorkspace,
  exportWorkspaceBackup,
  getMeta,
  importWorkspaceBackup,
  loadAllSets,
  loadFavourites,
  loadMyLists,
  META_KEYS,
  migrateLocalStorageToWorkspace,
  MIGRATION_VERSION,
  previewBackup,
  resetWorkspaceBootstrap,
  resetWorkspaceDb,
  useMemoryWorkspace,
} from '../../src/lib/db';

describe('workspace IndexedDB layer', () => {
  beforeEach(() => {
    localStorage.clear();
    resetWorkspaceBootstrap();
    resetWorkspaceDb();
    useMemoryWorkspace();
  });

  afterEach(() => {
    localStorage.clear();
    resetWorkspaceBootstrap();
    resetWorkspaceDb();
  });

  it('migrates sets, mylists, favs, and recent from localStorage', async () => {
    localStorage.setItem(
      'stuti:sets:v2',
      JSON.stringify({
        v: 2.1,
        activeId: 'set-1',
        sets: [
          {
            v: 2.1,
            id: 'set-1',
            title: 'Sunday',
            date: '2026-12-13',
            service: 'sunday_morning',
            rows: [],
            updatedAt: 1,
            createdAt: 1,
          },
        ],
      }),
    );
    localStorage.setItem(
      'stuti:mylists:v1',
      JSON.stringify([
        {
          id: 'list-1',
          title: 'Favourites choir',
          songIds: ['hi-a'],
          createdAt: 1,
          updatedAt: 2,
        },
      ]),
    );
    localStorage.setItem(
      'stuti:favs',
      JSON.stringify({ v: 1, items: [{ id: 'hi-a', title: 'A', lang: 'hi', badge: 'TLBC #1' }] }),
    );
    localStorage.setItem(
      'stuti:recent',
      JSON.stringify({
        v: 1,
        items: [{ id: 'hi-a', title: 'A', lang: 'hi', badge: 'TLBC #1', at: '2026-12-08T00:00:00.000Z' }],
      }),
    );

    const result = await migrateLocalStorageToWorkspace();
    expect(result.ok).toBe(true);
    expect(result.alreadyDone).toBe(false);
    expect(result.counts.sets).toBe(1);
    expect(result.counts.mylists).toBe(1);
    expect(result.counts.favourites).toBe(1);
    expect(result.counts.recent).toBe(1);

    const sets = await loadAllSets();
    expect(sets.activeId).toBe('set-1');
    expect(sets.sets).toHaveLength(1);
    expect(await loadMyLists()).toHaveLength(1);
    expect(await loadFavourites()).toHaveLength(1);
    expect(await getMeta<number>(META_KEYS.migrationVersion)).toBe(MIGRATION_VERSION);

    // Original LocalStorage untouched
    expect(localStorage.getItem('stuti:sets:v2')).toBeTruthy();
  });

  it('migration is idempotent', async () => {
    localStorage.setItem(
      'stuti:mylists:v1',
      JSON.stringify([{ id: 'l1', title: 'A', songIds: [], createdAt: 1, updatedAt: 1 }]),
    );
    const first = await migrateLocalStorageToWorkspace();
    expect(first.ok).toBe(true);
    expect(first.alreadyDone).toBe(false);
    const second = await migrateLocalStorageToWorkspace();
    expect(second.ok).toBe(true);
    expect(second.alreadyDone).toBe(true);
    expect(await loadMyLists()).toHaveLength(1);
  });

  it('ensureWorkspace bootstraps once', async () => {
    const a = await ensureWorkspace();
    const b = await ensureWorkspace();
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
  });

  it('exports and restores v2 workspace backup', async () => {
    localStorage.setItem('stuti:prefs', JSON.stringify({ theme: 'dark', size: 3 }));
    localStorage.setItem(
      'stuti:sets:v2',
      JSON.stringify({
        v: 2.1,
        sets: [
          {
            v: 2.1,
            id: 'set-x',
            title: 'X',
            date: '2026-12-20',
            service: 'other',
            rows: [],
            updatedAt: 5,
            createdAt: 5,
          },
        ],
      }),
    );
    await migrateLocalStorageToWorkspace({ force: true });

    const json = await exportWorkspaceBackup();
    const preview = previewBackup(json);
    expect(preview.compatible).toBe(true);
    expect(preview.version).toBe(2);
    expect(preview.sets).toBe(1);

    localStorage.clear();
    resetWorkspaceBootstrap();
    resetWorkspaceDb();
    useMemoryWorkspace();

    const result = await importWorkspaceBackup(json);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.workspace).toBe(true);
    expect(JSON.parse(localStorage.getItem('stuti:prefs') || '{}')).toMatchObject({ theme: 'dark' });
    expect((await loadAllSets()).sets).toHaveLength(1);
  });

  it('preview rejects incompatible future versions', () => {
    const preview = previewBackup(
      JSON.stringify({ app: 'stuti', v: 99, local: {}, workspace: { sets: { sets: [] } } }),
    );
    expect(preview.compatible).toBe(false);
    expect(preview.reason).toBe('incompatible');
  });
});
