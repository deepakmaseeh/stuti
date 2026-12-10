/**
 * Apply verse/chorus section structure from an all-songs Word export.
 *
 * Source default: Downloads/Stuti-all-songs (3) - Copy.docx
 * Usage:
 *   npx tsx scripts/apply-sections-from-export-docx.ts --dry-run
 *   npx tsx scripts/apply-sections-from-export-docx.ts
 *   npx tsx scripts/apply-sections-from-export-docx.ts --doc "C:/path/to/file.docx"
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import JSZip from 'jszip';

const DEFAULT_DOC = join(
  process.env.USERPROFILE ?? process.env.HOME ?? '',
  'Downloads',
  'Stuti-all-songs (3) - Copy.docx',
);
const SONGS = join(process.cwd(), 'src/content/songs');
const REPORT = join(process.cwd(), 'docs/exports/apply-sections-from-export-report.json');
const dryRun = process.argv.includes('--dry-run');
/** Keep in sync with catalog validate fixture (tests/unit/validate.test.ts). */
const TODAY = '2026-11-19';

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  if (i < 0) return undefined;
  return process.argv[i + 1];
}

const DOC = argValue('--doc') ?? DEFAULT_DOC;

type LineOut = { n: string; r: string; e: string; x?: number };
type SectionOut = {
  type: 'verse' | 'chorus' | 'bridge' | 'refrain' | 'other';
  label: string;
  lines: LineOut[];
};

function stripXml(s: string): string {
  return s
    .replace(/<w:tab[^/]*\/>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function paragraphsFromDocx(path: string): Promise<string[]> {
  const zip = await JSZip.loadAsync(readFileSync(path));
  const file = zip.file('word/document.xml');
  if (!file) throw new Error('word/document.xml missing in docx');
  const xml = await file.async('string');
  const paras = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? [];
  return paras.map(stripXml).filter(Boolean);
}

const ID_RE = /^ID:\s*([a-z]{2}-[a-z0-9-]+)$/i;
const TYPE_WORDS = 'verse|chorus|bridge|refrain|other';
/** Match export headers and common mangled edits like `(CHORUS (chorus)`. */
const HEADER_RE = new RegExp(
  `^\\(?\\s*(VERSE\\s*\\d+|CHORUS(?:\\s*\\d+)?|REFRAIN(?:\\s*\\d+)?|BRIDGE(?:\\s*\\d+)?)\\s*(?:[(\\s]+(${TYPE_WORDS})\\)?)?\\s*(.*)$`,
  'i',
);
const BOOK_RE = /^(SS|TLBC|TLBE|XMAS)\b/i;
const RIGHTS_RE = /^Rights:/i;
const META_RE = /^(Aliases:|Song \d+ of)/i;

function titleCaseLabel(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\s+/g, ' ');
}

function inferType(label: string, explicit?: string): SectionOut['type'] {
  if (explicit) {
    const t = explicit.toLowerCase();
    if (t === 'verse' || t === 'chorus' || t === 'bridge' || t === 'refrain' || t === 'other') return t;
  }
  const l = label.toLowerCase();
  if (l.startsWith('chorus')) return 'chorus';
  if (l.startsWith('refrain')) return 'refrain';
  if (l.startsWith('bridge')) return 'bridge';
  if (l.startsWith('verse')) return 'verse';
  return 'other';
}

function parseRepeatSuffix(text: string): { n: string; x?: number } {
  let n = text.trim();
  let x: number | undefined;
  const m1 = n.match(/\s*[×xX]\s*([2-9])\s*$/);
  if (m1) {
    x = Number(m1[1]);
    n = n.slice(0, m1.index).trim();
  } else {
    const m2 = n.match(/(?:\.{2,}|…+)\s*\(?\s*([2-9])\s*\)?\s*$/);
    if (m2) {
      x = Number(m2[1]);
      n = n.slice(0, m2.index).replace(/[.…]+$/g, '').trim();
    }
  }
  n = n.replace(/[.…]+$/g, '').trim();
  return x ? { n, x } : { n };
}

function hasDevanagari(s: string): boolean {
  return /[\u0900-\u097F]/.test(s);
}

function looksLikeRomanOrEn(s: string): boolean {
  if (!s || hasDevanagari(s)) return false;
  if (HEADER_RE.test(s) || ID_RE.test(s) || RIGHTS_RE.test(s) || BOOK_RE.test(s) || META_RE.test(s)) {
    return false;
  }
  // Prefer latin letters
  const letters = s.replace(/[^A-Za-z]/g, '');
  return letters.length >= 3;
}

function parseSongBody(paras: string[]): SectionOut[] {
  const sections: SectionOut[] = [];
  let current: SectionOut | null = null;
  let pendingNative: LineOut | null = null;
  let songHasDev = false;

  const flushPending = () => {
    if (pendingNative && current) {
      if (pendingNative.n) current.lines.push(pendingNative);
      pendingNative = null;
    }
  };

  const startSection = (label: string, type: SectionOut['type']) => {
    flushPending();
    current = { type, label, lines: [] };
    sections.push(current);
  };

  for (const raw of paras) {
    if (RIGHTS_RE.test(raw) || ID_RE.test(raw)) {
      flushPending();
      break;
    }
    // Aliases / "Song N of" are metadata, not end-of-song
    if (META_RE.test(raw)) continue;
    if (BOOK_RE.test(raw) && !current) continue;
    // Title / roman title lines before first section — skip
    if (!current && !HEADER_RE.test(raw)) {
      if (hasDevanagari(raw)) songHasDev = true;
      continue;
    }

    const hm = raw.match(HEADER_RE);
    if (hm) {
      const label = titleCaseLabel(hm[1]!);
      const type = inferType(label, hm[2]);
      const rest = (hm[3] ?? '').trim();
      startSection(label === 'Chorus' ? 'Chorus' : label, type);
      if (rest) {
        if (hasDevanagari(rest)) songHasDev = true;
        const { n, x } = parseRepeatSuffix(rest);
        if (n) pendingNative = { n, r: '', e: '', ...(x ? { x } : {}) };
      }
      continue;
    }

    if (!current) continue;

    if (hasDevanagari(raw)) songHasDev = true;

    // Attach latin follow-on as r/e only for Hindi songs
    if (songHasDev && pendingNative && looksLikeRomanOrEn(raw)) {
      if (!pendingNative.r) pendingNative.r = raw;
      else if (!pendingNative.e) pendingNative.e = raw;
      else {
        flushPending();
        const { n, x } = parseRepeatSuffix(raw);
        pendingNative = { n, r: '', e: '', ...(x ? { x } : {}) };
      }
      continue;
    }

    flushPending();
    const { n, x } = parseRepeatSuffix(raw);
    if (!n) continue;
    pendingNative = { n, r: '', e: '', ...(x ? { x } : {}) };
  }
  flushPending();

  // Prefer a single chorus section: keep first chorus, drop later identical-type duplicates' type only if empty
  return sections.filter((s) => s.lines.length > 0);
}

/** Collapse multiple chorus sections into one (first) + keep verses; validator prefers one chorus. */
function preferOneChorus(sections: SectionOut[]): SectionOut[] {
  const choruses = sections.filter((s) => s.type === 'chorus' || s.type === 'refrain');
  if (choruses.length <= 1) return sections;
  const firstChorus = choruses[0]!;
  const out: SectionOut[] = [];
  let chorusPlaced = false;
  for (const s of sections) {
    if (s.type === 'chorus' || s.type === 'refrain') {
      if (!chorusPlaced) {
        out.push({ ...firstChorus, type: 'chorus', label: 'Chorus' });
        chorusPlaced = true;
      }
      // skip additional choruses (lyrics already in first or intentional repeats via flag)
      continue;
    }
    out.push(s);
  }
  return out;
}

function normLine(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u0964\u0965]/g, '')
    .replace(/[^\u0900-\u097Fa-z0-9]+/g, '')
    .slice(0, 64);
}

function typesKey(sections: SectionOut[]): string {
  return sections.map((s) => s.type).join(',');
}

function lineCount(sections: SectionOut[]): number {
  return sections.reduce((n, s) => n + s.lines.length, 0);
}

function hasChorus(sections: SectionOut[]): boolean {
  return sections.some((s) => s.type === 'chorus' || s.type === 'refrain');
}

/** Structure-focused: prioritize chorus adds; avoid English unlabeled-stanza parser noise. */
function shouldApply(
  prev: SectionOut[],
  next: SectionOut[],
  lang: string,
): { apply: boolean; reason: string } {
  if (!next.length) return { apply: false, reason: 'empty-parse' };
  const prevLines = lineCount(prev);
  const nextLines = lineCount(next);
  if (prevLines > 0 && nextLines < Math.max(2, Math.floor(prevLines * 0.5))) {
    return { apply: false, reason: 'line-count-drop' };
  }
  const chorusAdded = !hasChorus(prev) && hasChorus(next);
  if (chorusAdded) return { apply: true, reason: 'chorus-added' };

  // Hindi restructures that keep a chorus (verse↔chorus relabel, order fixes)
  if (lang === 'hi' && hasChorus(next) && typesKey(prev) !== typesKey(next)) {
    return { apply: true, reason: 'hi-types-changed' };
  }
  return { apply: false, reason: 'structure-same' };
}

function mergeRomanFromExisting(next: SectionOut[], prev: SectionOut[]): SectionOut[] {
  const byNative = new Map<string, { r: string; e: string }>();
  for (const s of prev) {
    for (const l of s.lines) {
      const k = normLine(l.n);
      if (!k) continue;
      if (!byNative.has(k) && (l.r || l.e)) {
        byNative.set(k, { r: l.r ?? '', e: l.e ?? '' });
      }
    }
  }
  return next.map((sec) => ({
    ...sec,
    lines: sec.lines.map((l) => {
      if (l.r || l.e) return l;
      const hit = byNative.get(normLine(l.n));
      if (!hit) return l;
      return { ...l, r: hit.r, e: hit.e };
    }),
  }));
}

type SongJson = {
  sections: SectionOut[];
  display?: { chorusAfterEachVerse?: boolean };
  updated?: string;
  [k: string]: unknown;
};

function pathForId(id: string): string {
  const [lang, ...rest] = id.split('-');
  return join(SONGS, lang!, `${rest.join('-')}.json`);
}

async function main() {
  if (!existsSync(DOC)) {
    console.error(`Missing DOCX: ${DOC}`);
    process.exit(1);
  }

  const paras = await paragraphsFromDocx(DOC);
  const byId = new Map<string, string[]>();
  let curId: string | null = null;
  let buf: string[] = [];

  const flush = () => {
    if (curId) byId.set(curId, buf);
    curId = null;
    buf = [];
  };

  for (const p of paras) {
    const m = p.match(ID_RE);
    if (m) {
      flush();
      curId = m[1]!.toLowerCase();
      buf = [];
      continue;
    }
    if (curId) buf.push(p);
  }
  flush();

  let updated = 0;
  let unchanged = 0;
  let missingFile = 0;
  let parseEmpty = 0;
  let skippedDestructive = 0;
  const missingIds: string[] = [];
  const updatedIds: string[] = [];
  const emptyIds: string[] = [];
  const destructiveIds: string[] = [];

  for (const [id, body] of byId) {
    const file = pathForId(id);
    if (!existsSync(file)) {
      missingFile += 1;
      missingIds.push(id);
      continue;
    }

    let parsed = preferOneChorus(parseSongBody(body));
    if (!parsed.length) {
      parseEmpty += 1;
      emptyIds.push(id);
      continue;
    }

    const song = JSON.parse(readFileSync(file, 'utf8')) as SongJson;
    const prev = (song.sections ?? []) as SectionOut[];
    parsed = mergeRomanFromExisting(parsed, prev);

    const lang = id.split('-')[0] ?? '';
    const decision = shouldApply(prev, parsed, lang);
    if (!decision.apply) {
      if (decision.reason === 'line-count-drop') {
        skippedDestructive += 1;
        destructiveIds.push(id);
      } else {
        unchanged += 1;
      }
      continue;
    }

    const nextHasChorus = hasChorus(parsed);
    const nextDisplay = {
      ...(song.display ?? {}),
      chorusAfterEachVerse: nextHasChorus ? true : Boolean(song.display?.chorusAfterEachVerse),
    };

    song.sections = parsed;
    song.display = nextDisplay;
    song.updated = TODAY;
    // If roman/en layers claim draft but lines lost r/e in the DOCX round-trip, mark missing
    const layers = (song.layers as { roman?: string; en?: string } | undefined) ?? {};
    const anyMissingR = parsed.some((s) => s.lines.some((l) => !(l.r ?? '').trim()));
    const anyMissingE = parsed.some((s) => s.lines.some((l) => !(l.e ?? '').trim()));
    if (layers.roman && layers.roman !== 'missing' && anyMissingR) layers.roman = 'missing';
    if (layers.en && layers.en !== 'missing' && anyMissingE) layers.en = 'missing';
    song.layers = layers;
    updated += 1;
    updatedIds.push(`${id}:${decision.reason}`);
    if (!dryRun) writeFileSync(file, `${JSON.stringify(song, null, 2)}\n`, 'utf8');
  }

  const report = {
    dryRun,
    doc: DOC,
    songsInDoc: byId.size,
    updated,
    unchanged,
    missingFile,
    parseEmpty,
    skippedDestructive,
    missingIds,
    emptyIds: emptyIds.slice(0, 50),
    destructiveIds: destructiveIds.slice(0, 50),
    updatedIds: updatedIds.slice(0, 220),
    updatedIdsTotal: updatedIds.length,
  };

  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

void main();
