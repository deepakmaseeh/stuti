# Local-first workspace & optional D1 short links

## Privacy boundaries

| Data | Storage | Cloud |
|------|---------|-------|
| Theme / lyric size / UI prefs | LocalStorage | Never |
| Worship Sets, My Lists, favourites, recent, themes, local assets | IndexedDB `stuti-workspace` (+ LocalStorage mirror during migration) | Only if user explicitly shares a snapshot |
| Offline mistake reports | IndexedDB `stuti-reports` | Submitted only when user reports |
| Full workspace backups | Download JSON in browser | Never uploaded by the app |
| Custom backgrounds / media | IndexedDB assets | Never uploaded; share recipients get default backgrounds |

## IndexedDB schema (`stuti-workspace` v1)

Stores: `meta`, `sets`, `mylists`, `favourites`, `recent`, `recentLetters`, `themes`, `assets`.

Migration from LocalStorage keys (`stuti:sets:v2`, `stuti:mylists:v1`, `stuti:favs`, `stuti:recent`, `stuti:recentLetters`) is idempotent and does **not** clear LocalStorage.

## Backup format

- **v1** — `{ app, v:1, local, reportQueue? }` LocalStorage envelope (still importable).
- **v2** — adds `workspace` object with sets/lists/favs/themes/assets. Settings → Export uses v2 when the workspace DB is available.

## Optional D1 short links

- Code: `workers/share-d1.ts`, SQL: `migrations/d1/0001_shares.sql`.
- Disabled unless `SHARE_D1_ENABLED=true` **and** a `SHARE_DB` D1 binding exists.
- Production remains disabled (`SHARE_D1_ENABLED=false` in `wrangler.toml`).
- Agents must not run `wrangler d1 create` or `--remote` migrations.

### Local developer setup

1. Copy `.dev.vars.example` → `.dev.vars` (gitignored) so `SHARE_D1_ENABLED=true` for local Worker only.
2. `wrangler.toml` already binds local D1 `stuti-shares-local` with a placeholder `database_id` and `preview_database_id`. Production `[vars] SHARE_D1_ENABLED` stays `"false"`.
3. Apply migrations locally only:
   `npx wrangler d1 migrations apply stuti-shares-local --local`
4. Run `npx wrangler dev` (after `npm run build` if you need assets). Share sheet can offer “Create short link” after confirm when the Worker probe succeeds.
5. Do **not** run `wrangler d1 create`, `--remote` migrate, or deploy without explicit approval.
