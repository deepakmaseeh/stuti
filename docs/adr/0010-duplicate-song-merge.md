# ADR 0010 — Merge TLBC 196 / 416 duplicate

**Date:** 2026-12-08  
**Status:** Accepted

## Context

Audit DEF-011 found two published Hindi songs for the same hymn:

- `hi-teri-stuti-ham-kare-aradhana-kare` (TLBC **196**) — chorus + verses, media, `chorusAfterEachVerse`
- `hi-teree-stooti-hm-kren-aaradhna-kren` (TLBC **416**) — spelling variants; chorus stored as Verse 1

## Decision

Keep **196** as the canonical file. Attach TLBC **416** as a second `numbers[]` entry, merge aliases + unique YouTube clips, delete the 416 file, and 301-redirect the old song URL via `public/_redirects`.

## Likely duplicates (manual triage — not auto-merged)

Validator `w-duplicate` / audit sample pairs to review with a content owner:

| Keep / review | Pair note |
|---------------|-----------|
| TLBC 113 ↔ 396 | `khud-ko-main-deta-hun` vs `khudko-main-deta-hoon-…` |
| TLBC 108 ↔ 261 | `karte-hai-teri-ham-stuti` vs `krte-hai-teree-hm-stuti-…` |
| TLBC 239 ↔ 430 | `too-kbhee-n-chhodega` vs `abrahm-ka-prbhu-…-2` |
| TLBC 421 ↔ 443 | वह vs वो spelling variants |
| TLBC 19 vs 20 | Same title, **different** lyrics — do not merge |
| TLBC 252 / 427 / 440 | “दया से” / “कृपा से” cluster |

## Consequences

Book page and set add-by-number resolve both 196 and 416 to one song. Old deep links to the deleted slug redirect once on Cloudflare Pages.
