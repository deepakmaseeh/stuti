# ADR 0012 — Custom slide theme MVP

**Date:** 2026-12-08  
**Status:** Accepted

## Context

Set editor custom slides had no background or text-size controls. A full PowerPoint-like designer (arbitrary aspect ratio, image library, fonts, dual-monitor presenter view) is outside Stuti’s specs and brand-export model.

## Decision

Ship a small **slide theme MVP**:

- Set-level `slideTheme: { bg, textScale }` on WorshipSet v2.1
- Optional per-`SlideRow` `bg` / `textScale` overrides
- `bg`: `leather` | `black` | `white` | `maroon` (brand solids only)
- `textScale`: `small` | `medium` | `large`
- Wired through `buildSlides()` → Present and set PPT export; layout stays **16:9**

## Out of scope (later)

- Background images / uploads  
- Custom slide dimensions (4:3, etc.)  
- Font pickers  
- Freeform boxes / shapes  
- In-app dual-screen presenter view with speaker notes  

## Consequences

Operators can tint custom slides and bump text size without leaving Stuti’s branded Present/PPT path. Full designer work needs a separate product decision.
