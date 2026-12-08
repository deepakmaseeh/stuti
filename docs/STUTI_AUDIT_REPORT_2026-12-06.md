# StutiSong.in — Complete Website Audit Report

| Field | Value |
|-------|-------|
| **Live site** | https://stutisong.in |
| **Repository** | https://github.com/deepakmaseeh/stuti |
| **Audit date** | 6 December 2026 |
| **Mode** | Read-only (no code, config, or production changes) |
| **Evidence** | Live browser + source inspection + local unit/validate + GitHub Actions |

---

## Release readiness

**Not ready for production.**

Core browse / read / set-planning flows work on the live site, but:

1. First-visit onboarding teaches a removed Number search UI  
2. Main-branch CI is red  
3. Duplicate song-add to a worship set reports success without adding  
4. Several settings save values that do not affect find/search flows  

### Conditions for approval

- [ ] DEF-001 + DEF-007 — tour and guide match letter-browse / book list  
- [ ] DEF-003 — honest duplicate-add behaviour  
- [ ] DEF-008 — CI independence check green  
- [ ] Obsolete E2E quarantined or updated for v3 UI  
- [ ] DEF-010 — contrast fixed or documented exception  
- [ ] Content owner decision on TLBC 196 vs 416  
- [ ] Offline smoke test signed off  

---

## 1. Executive summary

Stuti Songs is an Astro 5 static PWA with Preact islands, MiniSearch indexes at build time, localStorage for sets/lists/prefs, and a Cloudflare Worker for reports/admin.

The product intentionally moved to **letter/topic browse only** (`STUTI_MASTER_SPEC.md` §6), but tours, settings, offline caches, and many E2E specs still assume Number/Words search.

| Area | Status | Notes |
|------|--------|-------|
| Homepage / hymnbooks | Working | Empty This Sunday CTA; first-visit tour outdated |
| Letter browse search | Working | Lang + book + category filters live |
| MiniSearch full-text | **Inactive in UI** | Indexes + unit tests live; `WordSearch` unmounted |
| Worship sets | Mostly working | Create/add-by-number OK; duplicate add false success |
| My Lists | Mostly working | Duplicate add correctly returns false |
| Settings | Partial | Theme/size work; book/name/time/persist misleading |
| Data integrity | Clean IDs | 0 validate errors; 1 exact lyric duplicate pair |
| CI on main | **Failing** | clickup independence + obsolete E2E |

### Headline metrics

| Metric | Value | Source |
|--------|-------|--------|
| Song JSON files | 552 | `src/content/songs` |
| Unit tests | **141/141 passed** | `npm test` (local) |
| Validate | **0 errors**, 1466 warnings | `npm run validate` |
| E2E (CI main) | 129 passed / **108 failed** / 1 flaky | Actions run `46849882134` |
| Home TTFB | ~0.31s · 25 KB | Live CF HIT |
| Lighthouse (local Nov 19) | Home P≈0.94–0.95; A/BP/SEO=1 | `.lighthouseci/reports` |

---

## 2. Application architecture

### Stack

- Astro **5.18** (static) + Preact islands + plain CSS  
- MiniSearch **7** (build-time indexes under `public/search/`)  
- `@vite-pwa/astro` injectManifest · `src/sw.ts`  
- Cloudflare Worker: `workers/report.ts`  
- Decap CMS: `/admin/cms/`  

### Spec authority (from `AGENTS.md`)

`STUTI_MASTER_SPEC.md` > `STUTI_SETLISTS_AND_FIXES.md` > `STUTI_DESKTOP_ADDON.md` > `STUTI_FIXES_AND_LAUNCH.md` > `STUTI_BUILD_SPEC.md`

### Key routes

| Path | Purpose |
|------|---------|
| `/` | Home — This Sunday, hymnbooks |
| `/search/` | Letter / category browser (`LetterBrowser`) |
| `/song/[id]/` | Static song page |
| `/books/`, `/books/[book]/` | Hymnbook catalog / number-order list |
| `/sets/`, `/sets/edit/`, `/sets/view/` | Worship sets |
| `/settings/` | Legacy settings page (sheet is primary) |
| `/guide/`, `/about/` | Guide + about |
| `/downloads/` | Offline book packs |
| `/present/`, `/slides/` | Present + PPTX |

### Storage

| Data | Where |
|------|-------|
| Worship sets v2.1 | `localStorage` → `stuti:sets:v2` |
| My Lists | `localStorage` → `stuti:mylists:v1` |
| Prefs / favs / recents | `localStorage` → `stuti:prefs`, `stuti:favs`, … |
| Offline report queue | **IndexedDB** `stuti-reports` (not in export) |
| Offline books | Cache Storage `stuti-pages` + `stuti:downloads` |

### Important: MiniSearch vs live UI

| Layer | Status |
|-------|--------|
| Build indexes (`scripts/build-indexes.ts`) | Live |
| Library (`src/lib/search.ts`) | Live |
| Unit tests | Live (12 search tests pass) |
| **Product UI** | **Dead** — only `WordSearch.tsx` calls `query()`; **no page mounts it** |
| Live find UX | `LetterBrowser` + `browse-*.json` + book/category filters |

---

## 3. Homepage audit

**Evidence:** live browser @ 390×844 · https://stutisong.in/

| Check | Result | Evidence |
|-------|--------|----------|
| First-time empty state | Pass | “No set planned yet” + Plan this Sunday |
| Hymnbooks list | Pass | TLBC 439 · TLBE 4 · SS 107 · XMAS 12 + Download |
| Bottom nav | Pass | Home / Search / Sets / Offline |
| Favourites discoverability | Weak | No homepage CTA explaining how to star a song |
| **First-visit tour** | **Fail** | Tip 1: “Tap Number…” → `/search/?tab=number` (removed UI) |

### DEF-001 — Misleading onboarding (High / P0)

- **Files:** `src/components/islands/FirstVisitTour.tsx`, `src/i18n/en.json` (`tour.step1Title`, `tour.step1Body`)  
- **Expected:** Tour teaches current letter-browse find  
- **Actual:** Tip 1 teaches Number search and links `?tab=number`; `SearchTabs` strips tab and mounts `LetterBrowser` only  
- **Evidence:** Live first-visit screenshot confirmed Tip 1 of 3  

---

## 4. Search interface and algorithm

### Live UI (letter browse) — working

`/search/` → `SearchTabs` → `LetterBrowser`

- Hindi / English toggle  
- Book filter (All / TLBC / XMAS on Hindi)  
- Category filter (Christmas, Praise, Worship, …)  
- Letter **य** opened 60+ songs with native + roman lines  
- No text search box (per MASTER §6)  

### MiniSearch (implemented, not mounted)

**Files:** `src/lib/search.ts`, `scripts/build-indexes.ts`, `src/lib/normalize.ts`

| Field | Content | Boost |
|-------|---------|-------|
| `title` | native + roman + en | 3 |
| `first` | first line n + r | 2 |
| `lines` | all lyric layers | 1 (default) |
| `aliases` | joined | 2 |
| `nums` | book+number variants | 2 |

Search options: `prefix: true`, `fuzzy: 0.2`, `combineWith: 'AND'`.

### Search test matrix

| # | Query type | Expected (user) | Actual live UI | MiniSearch (unit) |
|---|------------|-----------------|----------------|-------------------|
| 1 | Exact title | Find song | Letter by first letter only | Pass in tests |
| 2 | Partial title | Find song | Not available as text | Prefix in lib |
| 3 | Song number | Open song | Book page / set editor `12,46` / `?book=&n=` | nums + pin |
| 4 | First line | Find song | Not text-searchable | first boost 2 |
| 5 | Mid-lyric phrase | Find song | Not available | lines field |
| 6 | Hindi Devanagari | Find song | Browse letters only | Pass (यीशु, हिरणी) |
| 7 | Romanized Hindi | Find song | Roman under titles; no query box | normalizeToken |
| 8 | English | Find song | English letter browse | Pass (grace) |
| 9 | Spelling mistakes | Fuzzy find | N/A in UI | fuzzy 0.2 Latin only |
| 10–12 | Spaces / case / empty | Sensible | N/A text input | Handled in runQuery |
| 13–15 | Filters | Scoped | Book + Category work | No book filter in runQuery |
| 16–18 | Short/long/mobile | Stable | Mobile letter UI works; brief “Searching…” flash | N/A |

### DEF-002 — Search capability gap (High / P1)

Users (and the tour) expect typing a title/number. Spec removed text search, but MiniSearch indexes still build and offline downloads still cache `idx-*.json`. Keypad UI is orphaned (`Keypad` only in unwired `SongSidePanel`).

---

## 5. Worship sets audit

**Evidence:** live create + add `12, 46` + vitest of store APIs

| Action | Result |
|--------|--------|
| Create New set (This Sunday = 2026-12-06) | Pass — listed Upcoming |
| Add by hymn numbers 12, 46 | Pass — Opening gained two songs |
| Section headings template | Pass — Opening / Praise / Sermon / Closing |
| Share / Present / Start singing | Present in editor UI |
| **Duplicate same songId** | **Fail UX** — returns `true`, length unchanged |
| V1 migration dedupe | Risk — skips if title+date+count match |
| “This Sunday” pill | Any date in next 7 days, not only nextSunday() |

### DEF-003 — False success on duplicate set add (High / P0)

```ts
// src/lib/sets.ts — addSongToSet
if (set.items.some((x) => x.kind === 'song' && x.songId === song.songId)) return true;
```

- **Expected:** Return `false` or distinct “already added”; toast must not claim success  
- **Actual:** Returns `true`; `SongToolbar` toasts “added”  
- **Console proof:** `first: true`, `second: true`, `lenAfterFirst === lenAfterSecond === 1`  

---

## 6. My Lists audit

| Action | Result |
|--------|--------|
| Storage key | `stuti:mylists:v1` |
| Duplicate `addSongToCustomList` | Returns `false` + “already in this list” toast |
| Import share with duplicate IDs | decode keeps dupes; `createCustomList` Set-dedupes |
| Reorder songs | **No** reorder API/UI |
| Corrupt `import_list` | Silent no-op in `SetsHome` (no error toast) |
| Sets vs Lists clarity | Tabs on `/sets/` — OK; home does not explain difference |

---

## 7. Settings audit

Primary UI: Settings **sheet** (`SettingsSheet.tsx`). Legacy page: `/settings/` (`SettingsPanel.tsx`). Both write `stuti:prefs`.

| Setting | Works? | Persists? | Affects UI? | Issue |
|---------|--------|-----------|-------------|-------|
| Theme | Yes | Yes | Yes | — |
| Text size | Yes | Yes | Yes | Sheet max 4 vs storage `SIZE_STEPS` 6 |
| Roman lyrics | Yes | Yes | Yes | Default `r` true in sheet/Base vs false in storage DEFAULT |
| Musician key | Yes | Yes | Set editor only | Not on song page |
| **Our church uses** | Saves | Yes | **No** on LetterBrowser | Only orphaned Keypad |
| **Church name / service time** | Saves | Yes | **Nowhere** | Dead prefs |
| **Keep downloads safe** | Pref flips | Yes | Misleading | Ignores `persist()` boolean |
| Clear recent | Yes | Yes | Yes | Always success toast |
| Export data | Downloads JSON | N/A | Partial | **No import**; IDB queue omitted |

---

## 8. About and Guide audit

**Live guide:** https://stutisong.in/guide/

| Doc claim | Live UI | Severity |
|-----------|---------|----------|
| Find via letter + Book/Topic | Matches | OK |
| Jump bar “50, 100…” on book page | **No jump bar** on `/books/tlbc/` | Medium (DEF-007) |
| Tour Tip 1 Number search | Removed | High (DEF-001) |
| Church name in Settings useful | Stored unused | Low |
| About vs Guide contact blocks | Duplicated maker/contact | Low |
| Privacy: no tracking for readers | Matches (optional CF analytics only if token) | OK |

---

## 9. Duplicate and data integrity

**Scan:** 552 songs (`en` 111, `hi` 441) · 4 books · `npm run validate` exit 0

| Check | Result |
|-------|--------|
| Duplicate path IDs | **0** |
| Duplicate (book, number) | **0** |
| Missing titles / empty lyrics | **0** |
| Exact full-lyric duplicate | **1 pair** |
| Likely duplicates | ~12–15 pairs |
| `permission_pending` unpublished | 2 |

### Exact duplicate (merge candidates)

| ID | File | TLBC |
|----|------|------|
| `hi-teri-stuti-ham-kare-aradhana-kare` | `hi/teri-stuti-ham-kare-aradhana-kare.json` | **196** |
| `hi-teree-stooti-hm-kren-aaradhna-kren` | `hi/teree-stooti-hm-kren-aaradhna-kren.json` | **416** |

Normalized lyrics are byte-identical. Both `publish: true`, `rights: licensed`.

### Likely duplicates (sample)

| Pair | TLBC | Evidence |
|------|------|----------|
| `hi-khud-ko-main-deta-hun` ↔ `hi-khudko-main-deta-hoon-…` | 113 / 396 | Title ~97%; Jaccard 0.931 |
| `hi-karte-hai-teri-ham-stuti` ↔ `hi-krte-hai-teree-hm-stuti-…` | 108 / 261 | Same first line; Jaccard 0.931 |
| `hi-too-kbhee-n-chhodega` ↔ `hi-abrahm-ka-prbhu-…-2` | 239 / 430 | Validator `w-duplicate`; Jaccard 0.973 |
| `hi-vada-jo-kiya-vh-nibhana-…` ↔ `hi-vada-jo-kiya-vo-nibhana-…` | 421 / 443 | वह vs वो spelling |

### Manual review

- TLBC **19** vs **20** — same title, different lyrics  
- “दया से” / “कृपा से” cluster: TLBC **252 / 427 / 440** (252 title vs first-line mismatch)  

---

## 10. Privacy and security

| Topic | Finding |
|-------|---------|
| Local data | Prefs, favs, sets, lists, downloads meta in localStorage; reports in IDB |
| Server traffic | `POST /api/report` → Google Form; admin APIs; optional CF Web Analytics |
| XSS / HTML | No user HTML; `safeJsonLd`; share decode validates song ids; text children |
| CSP (live) | `default-src 'self'`; CF insights; youtube-nocookie; form-action Google Forms |
| Secrets | `.env.example` only; wrangler secrets documented |
| Report UX | Any non-ok → queued + “send when online”; error toast path unused |
| Decap | `/admin/cms` loads unpkg; GitHub backend — expected |

**Limitation:** No destructive prod pen-test; `npm audit` not run in this pass.

---

## 11. Offline / PWA

**File:** `src/sw.ts`

| Route | Strategy |
|-------|----------|
| Navigations | NetworkFirst (excl. `/admin/`) |
| `/search/*`, `/data/*` | StaleWhileRevalidate |
| Fonts / pptx | CacheFirst |
| Offline fallback | `/no-connection/` |

**Not fully verified live:** Airplane Mode after book download was not completed. Recommend: download TLBC → offline → open song → edit set → reconnect → flush reports.

---

## 12. Automated testing and CI/CD

### Local (this machine)

```
npm test     → 26 files, 141 tests passed
npm run validate → 0 error(s), 1466 warning(s)
```

### GitHub Actions (main)

| Workflow | Run | Result |
|----------|-----|--------|
| validate | `46849881876` | **Fail** — Independence check (clickup) |
| e2e | `46849882134` | **Fail** — 108 failed, 129 passed, 1 flaky |

### Failure classes

| Class | Examples | Type |
|-------|----------|------|
| Independence | `clickup` in `STUTI_INSTRUCTIONS.md` + `docs/design/*.html` URLs | Allowlist gap (DEF-008) |
| Obsolete E2E | `number-search`, `songs-list`, `browse-mobile` Number/Songs, `desktop-finder` keypad | Outdated vs MASTER |
| A11y | color-contrast on song / settings / dark | Real product (DEF-010) |
| Theme drift | expects `data-theme=contrast`; got `dark` | Test/product mismatch |

---

## 13. Responsive and accessibility

| Viewport / concern | Result |
|--------------------|--------|
| 390×844 mobile | Home/Search/Sets/Song usable; bottom nav can intercept mid-list clicks |
| Book page long list | 439 links — heavy scroll, no jump bar |
| Color contrast | CI axe serious failures — High for worship lighting |
| 1440 desktop 3-pane | Code present; not fully re-verified live this pass |

---

## 14. Performance

| Metric | Value | Source |
|--------|-------|--------|
| Home TTFB | 0.31s · 25 KB HTML | curl live CF HIT |
| Search HTML | 0.34s · 22 KB | live |
| Song HTML | 0.31s · 33 KB | live |
| browse-hi.json | 0.29s · 63 KB | live |
| Lighthouse Home | P≈0.94–0.95; A/BP/SEO=1 | local Nov 19 |
| LHCI URLs | Still includes `/set/` and Tamil song path | `lighthouserc.json` |

---

## 15. Complete defect register

| ID | Module | Title | Sev | Pri | Evidence |
|----|--------|-------|-----|-----|----------|
| DEF-001 | Onboarding | Tour teaches removed Number search | High | P0 | Live tip + `FirstVisitTour.tsx` |
| DEF-002 | Search | MiniSearch/WordSearch not mounted | High | P1 | No page imports WordSearch |
| DEF-003 | Sets | `addSongToSet` returns true on duplicate | High | P0 | `sets.ts` + vitest console |
| DEF-004 | Settings | `lastBookId` unused by browse/search | Medium | P1 | LetterBrowser default `all` |
| DEF-005 | Settings | Persist toggle ignores browser grant | Medium | P1 | `SettingsSheet.togglePersist` |
| DEF-006 | Settings | churchName/serviceTime unused | Low | P2 | Grep: sheet only |
| DEF-007 | Guide | Jump bar documented but absent | Medium | P1 | guide + `/books/tlbc/` live |
| DEF-008 | CI | clickup independence fails validate | High | P0 | CI job + git grep |
| DEF-009 | CI/E2E | ~108 E2E fails; many obsolete | High | P0 | Actions `46849882134` |
| DEF-010 | A11y | color-contrast on song/settings/dark | High | P1 | axe in CI |
| DEF-011 | Data | Exact duplicate TLBC 196 vs 416 | Medium | P1 | validate + lyric hash |
| DEF-012 | Data | Likely duplicate clusters | Medium | P2 | Content scan |
| DEF-013 | Reports | Non-ok always “queued” success UX | Medium | P1 | `report-queue.ts` |
| DEF-014 | Export | No restore; IDB queue excluded | Medium | P2 | `exportUserData` |
| DEF-015 | Lists | Corrupt import_list silent failure | Low | P2 | `SetsHome` |
| DEF-016 | Sets | This Sunday pill = 7-day window | Low | P3 | `SetsHome.tsx` |
| DEF-017 | Migration | V1 dedupe by title+date+count | Medium | P2 | `sets.ts` migrateFromV1 |
| DEF-018 | Settings | Dual settings default mismatch | Low | P2 | layers.r / size steps |
| DEF-019 | Search UX | “Searching…” loading flash/wrap | Low | P3 | Live screenshot |
| DEF-020 | LHCI | Stale collect URLs | Info | P3 | `lighthouserc.json` |

---

## 16. Recommended fixes (priority)

1. Fix tour + guide to letter browse / book list (no jump bar claim)  
2. `addSongToSet` return `false` + honest toast  
3. Allowlist CI markdown/HTML or scrub clickup URLs  
4. Quarantine obsolete E2E; keep `v3-phase*` specs  
5. Decide: remount WordSearch (opt-in) **or** stop shipping/caching unused indexes  
6. Wire or remove `lastBookId` / church fields / persist honesty  
7. Contrast tokens for song chrome  
8. Content pass on exact/likely duplicates  

---

## 17. Missing test coverage

| Gap | Needed test |
|-----|-------------|
| Duplicate `addSongToSet` semantics | Unit: second add false + UI toast |
| LetterBrowser filters | E2E: book/category change letter counts |
| Tour content vs live routes | E2E snapshot of tips |
| `exportUserData` round-trip | Import missing — add restore tests |
| Report API field mapping | Worker contract test for songId vs id |
| Offline after download | E2E with `context.setOffline(true)` |
| Share corrupt payloads | SetsView invalid + My List import error toast |

---

## 18. Roadmap

### Phase 1 — Critical
Tour/guide honesty · duplicate-add return value · CI allowlist · quarantine dead E2E

### Phase 2 — Core
Search remount or delete dead path · wire/remove prefs · report contract

### Phase 3 — UX / docs
Empty-state education · Sets vs Lists · import errors · content duplicate triage

### Phase 4 — Polish
Contrast · LHCI URL refresh · offline E2E · export/import · jump bar or guide fix

---

## Top 10 problems

1. First-visit tour / docs teach removed Number search  
2. Main CI red (clickup independence + mass obsolete E2E)  
3. Worship set duplicate add reports success without adding  
4. Full-text search dead in UI while indexes still built/cached  
5. Axe color-contrast failures on song/settings  
6. Preferred church book setting does nothing to find flows  
7. Persistent-storage toggle lies about browser grant  
8. Exact content duplicate TLBC 196 vs 416  
9. Report submit always soft-succeeds as “queued”  
10. No user-data restore path; guide jump bar missing  

---

## Testing limitations

Not completed in this pass:

- Full Airplane Mode offline journey after book download  
- Full tablet / 1440 desktop pane resize matrix  
- Share-link round-trip in a second browser profile  
- Production report POST with real Google Form verification  
- `npm audit` dependency CVE scan  

---

## Key source files to inspect

| Topic | Path |
|-------|------|
| First-visit tour | `src/components/islands/FirstVisitTour.tsx` |
| Search tabs / letter browse | `src/components/islands/SearchTabs.tsx`, `LetterBrowser.tsx` |
| Dead word search | `src/components/islands/WordSearch.tsx` |
| MiniSearch | `src/lib/search.ts`, `scripts/build-indexes.ts` |
| Sets store / duplicates | `src/lib/sets.ts` |
| My Lists | `src/lib/mylists.ts` |
| Settings sheet | `src/components/islands/SettingsSheet.tsx` |
| Export | `src/lib/storage.ts` → `exportUserData` |
| Guide jump bar claim | `src/pages/guide/index.astro` |
| Report queue | `src/lib/report-queue.ts`, `workers/report.ts` |
| Exact dup songs | `src/content/songs/hi/teri-stuti-ham-kare-aradhana-kare.json`, `…/teree-stooti-hm-kren-aaradhna-kren.json` |
| CI independence | `.github/workflows/validate.yml` |
| E2E (current vs obsolete) | `tests/e2e/v3-phase*.spec.ts` vs `number-search.spec.ts`, `songs-list.spec.ts` |

---

*End of report. Canvas preview was unavailable; this Markdown file is the reviewable deliverable.*
