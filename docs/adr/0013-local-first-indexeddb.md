# ADR 0013 — Local-first IndexedDB workspace

**Date:** 2026-12-08  
**Status:** Accepted

## Context

User-created data (Worship Sets, My Lists, favourites, recent history, future slide themes and local assets) lived primarily in `localStorage`. That works for small prefs but is fragile for larger workspaces, hard to migrate transactionally, and mixes preference keys with substantial content.

Privacy requirements: personal workspace stays on-device unless the user explicitly shares a snapshot. No file uploads. No automatic cloud sync.

## Decision

1. Introduce database `stuti-workspace` (IndexedDB) as the primary store for substantial user data.
2. Keep `localStorage` for small preferences (`stuti:prefs`, UI chrome) and as a compatibility mirror during migration.
3. Migrate existing keys (`stuti:sets:v2`, `stuti:mylists:v1`, `stuti:favs`, `stuti:recent`, `stuti:recentLetters`) into IndexedDB idempotently. Never clear LocalStorage solely because migration ran.
4. Dual-write from existing sync APIs (`sets.ts`, `mylists.ts`, `storage.ts`) so islands keep synchronous reads while IndexedDB stays current.
5. Backup format v2 embeds workspace stores + LocalStorage prefs; v1 import remains supported.
6. Offline report queue stays in separate DB `stuti-reports` (unchanged).
7. If IndexedDB is blocked, fall back to an in-memory backend for the session and keep LocalStorage as the durable path.

## Consequences

- Existing unit tests and sync set APIs continue to work.
- Phase 2 may retire LocalStorage mirrors for sets/lists after migration is proven in production use.
- Optional D1 short-link sharing (later) must never sync the full workspace — only explicit share snapshots.
