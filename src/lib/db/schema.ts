/**
 * Local-first workspace schema (IndexedDB).
 * Song catalogue stays in static JSON — only user-created data lives here.
 */

export const WORKSPACE_DB_NAME = 'stuti-workspace';
export const WORKSPACE_DB_VERSION = 1;

/** Recorded in the meta store after a successful LocalStorage → IDB copy. */
export const MIGRATION_VERSION = 1;

export const STORES = {
  meta: 'meta',
  sets: 'sets',
  mylists: 'mylists',
  favourites: 'favourites',
  recent: 'recent',
  recentLetters: 'recentLetters',
  themes: 'themes',
  assets: 'assets',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

export type MetaRecord = {
  key: string;
  value: unknown;
};

export type WorkspaceSetRecord = {
  id: string;
  /** Persisted WorshipSetV21-compatible JSON (rows canonical). */
  data: unknown;
  updatedAt: number;
  createdAt: number;
};

export type WorkspaceListRecord = {
  id: string;
  title: string;
  description?: string;
  songIds: string[];
  createdAt: number;
  updatedAt: number;
};

export type FavouriteRecord = {
  id: string;
  title: string;
  lang: string;
  badge: string;
  updatedAt: number;
};

export type RecentSongRecord = {
  id: string;
  title: string;
  lang: string;
  badge: string;
  at: string;
};

export type RecentLetterRecord = {
  /** Composite key: `${script}::${letter}` */
  key: string;
  script: string;
  letter: string;
  at: string;
};

export type SlideThemeRecord = {
  id: string;
  name: string;
  /** Structured theme payload (Phase 3 expands fields). */
  theme: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
  builtin?: boolean;
};

/** Local-only media (blob or data URL). Never uploaded. */
export type LocalAssetRecord = {
  id: string;
  name: string;
  mime: string;
  /** data: URL or empty when blob stored separately — Phase 1 stores dataUrl. */
  dataUrl: string;
  bytes: number;
  createdAt: number;
  updatedAt: number;
};

export type SetsBagRecord = {
  key: 'bag';
  v: 2.1;
  activeId?: string;
  /** Ordered set ids for display; full sets live in `sets` store. */
  order: string[];
  updatedAt: number;
};

export const META_KEYS = {
  migrationVersion: 'migrationVersion',
  migrationCompletedAt: 'migrationCompletedAt',
  schemaNote: 'schemaNote',
} as const;
