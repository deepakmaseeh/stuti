# ADR 0014 — Optional D1 short-link sharing (local-only foundation)

**Date:** 2026-12-08  
**Status:** Accepted (production disabled)

## Context

Encoded Worship Set share URLs can exceed ~1800 characters and break in chat apps. A short link stored in Cloudflare D1 would help, but privacy rules forbid automatic cloud sync of user workspaces.

## Decision

1. Implement Worker handlers in `workers/share-d1.ts` behind `SHARE_D1_ENABLED` + `SHARE_DB`.
2. Keep production `SHARE_D1_ENABLED=false` with no remote database id in `wrangler.toml`.
3. Store only an explicitly posted share snapshot (payload size capped); never favourites, backups, or IndexedDB dumps.
4. Require explicit human approval before remote D1 create, remote migrate, secrets, or deploy.

## Local enablement (this branch)

- Local D1 lives in `wrangler.local.toml` (placeholder `database_id` + `preview_database_id`). Production `wrangler.toml` has **no** D1 binding (placeholder IDs break deploy).
- `.dev.vars.example` documents `SHARE_D1_ENABLED=true` for local override; production `[vars]` stay false.
- Apply: `npx wrangler d1 migrations apply stuti-shares-local --local --config wrangler.local.toml` only.

## Consequences

- Local `wrangler dev` can exercise short links without a remote D1 database.
- Production deploy does not turn on sharing while `SHARE_D1_ENABLED=false`.
- UI offers short links only after explicit confirm when the Worker probe (or flag) says the API is available; nothing auto-uploads.
