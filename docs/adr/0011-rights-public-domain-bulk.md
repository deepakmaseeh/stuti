# ADR 0011 — Bulk set catalog rights to public_domain

**Date:** 2026-12-08  
**Status:** Accepted

## Context

Song info / rights UI was removed from the public song page. Product choice **B** was to rewrite catalog `rights.status` values of `licensed` to `public_domain` so remaining admin/export surfaces do not keep advertising “licensed” for this corpus.

## Decision

Run `scripts/set-rights-public-domain.ts` once against `src/content/songs/**/*.json`:

- Only `licensed` → `public_domain`
- Other statuses unchanged
- `updated` set to the run date when a file changes

Schema enum stays `public_domain` | `licensed` | … — no new `"public"` value. Admin/Decap can still set other statuses later.

## Consequences

This is an **explicit product/content choice**, not automated legal review. If any song is not actually public domain, restore `licensed` (or the correct status) on that file in Decap/admin and document evidence in `rights.*` fields.
