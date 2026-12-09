# ADR 0015 — Letter-browse remains primary search

**Date:** 2026-12-08  
**Status:** Accepted

## Context

MiniSearch indexes are generated at build time (`src/lib/search.ts`) and remain useful for number lookup, meta, and offline shards. The product master spec requires letter-browse as the primary search UX — not a second competing full-text experience.

## Decision

Keep letter-browse as the user-facing search. Retain MiniSearch infrastructure for number/meta helpers and future offline text search without adding a parallel UI in this pass.

## Consequences

No redesign of Search tabs in this enhancement cycle. Dead MiniSearch UI is not introduced; indexes stay generated for existing consumers.
