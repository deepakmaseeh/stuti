/**
 * Import new Hindi songs from a freeform song.docx (VERSE/CHORUS markers, no IDs).
 *
 * Usage:
 *   npx tsx scripts/import-song-docx-new.ts --dry-run
 *   npx tsx scripts/import-song-docx-new.ts
 *   npx tsx scripts/import-song-docx-new.ts --doc "C:/path/to/song.docx"
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import JSZip from 'jszip';
import {
  isChristmasTitle,
  normalizeForMatch,
  slugifyTitle,
} from '../src/lib/md-song-import';

const DEFAULT_DOC = join(process.env.USERPROFILE ?? process.env.HOME ?? '', 'Downloads', 'song.docx');
const HI_DIR = join(process.cwd(), 'src/content/songs/hi');
const REPORT = join(process.cwd(), 'docs/exports/import-song-docx-new-report.json');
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

const HEADER_RE =
  /^\(?\s*(VERSE\s*\d+|CHORUS(?:\s*\d+)?|REFRAIN(?:\s*\d+)?|BRIDGE(?:\s*\d+)?)\s*(?:[(\s]+(verse|chorus|bridge|refrain|other)\))?\.?\s*(.*)$/i;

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
  n = n
    .replace(/[.…|]+$/g, '')
    .replace(/\|\|.*$/g, '')
    .replace(/^\(+|\)+$/g, '')
    .trim();
  return x ? { n, x } : { n };
}

/** Split over-glued Devanagari blobs on danda / sentence boundaries when very long. */
function splitLyricBlob(text: string): string[] {
  const t = text.trim();
  if (t.length < 90) return [t];
  // Prefer splitting on Devanagari danda or clear phrase breaks
  const parts = t
    .split(/(?<=[।!?])\s+|(?<=[।])|(?<=……(?:\.{0,3})?\(?\d\)?)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1) return parts;
  // Soft-split on common Hindi conjunctions when still one blob
  const soft = t.split(/(?<=है|हूँ|हूं|गया|गई|हैं|हो)\s+(?=[\u0900-\u097F])/);
  if (soft.length > 1 && soft.every((p) => p.length >= 8)) return soft.map((p) => p.trim());
  return [t];
}

function preferOneChorus(sections: SectionOut[]): SectionOut[] {
  const choruses = sections.filter((s) => s.type === 'chorus' || s.type === 'refrain');
  if (choruses.length <= 1) return sections;
  const first = choruses[0]!;
  const out: SectionOut[] = [];
  let placed = false;
  for (const s of sections) {
    if (s.type === 'chorus' || s.type === 'refrain') {
      if (!placed) {
        out.push({ ...first, type: 'chorus', label: 'Chorus' });
        placed = true;
      }
      continue;
    }
    out.push(s);
  }
  return out;
}

type DraftSong = { title: string; sections: SectionOut[] };

/** Canonical titles in song.docx order (messy file — explicit split is reliable). */
const KNOWN_TITLES = [
  'तेरे पंखो में चंगाई है',
  'सारे जहाँ का बादशाह',
  'विश्वासयोग्य परमेश्वर है तु',
  'यीशु मसीह भरोसा मेरा',
  'तूने किया खाली अपने आप को',
  'यहोवा राजा है, सामर्थ से भरा',
  'निर्जल देश में नदियाँ बहाएगा',
  'तेरे कोड़े खाने से',
  'सहारा मुझको चाहिये सहारा दे मुझे खुदा',
  'नाराज़गी में करे तू देरी',
  'चाक पर अपनी रख मुझे',
  'दिल से आराधना करू मैं',
  'तुझसा इस जहां में और कोई है नहीं',
  'हर सवाल का जवाब तू',
  'तेरी स्तुति मैं करूं आराधना करूं',
  'चिंता न कर, वो तेरे साथ है',
  'आसमा से कोई, दाहाती पे आया',
  'जनम लियो, जनम लियो',
];

function cleanTitle(raw: string): string {
  return raw
    .replace(/(?:\.{2,}|…+)\s*\(?\s*[2-9]\s*\)?\s*$/g, '')
    .replace(/[.…,]+$/g, '')
    .trim();
}

function matchKnownTitle(line: string): string | null {
  // Refrain/lyric repeats of the title (……(2)) are not title declarations
  if (/(?:\.{2,}|…+)\s*\(?\s*[2-9]\s*\)?/.test(line)) return null;
  const cleaned = cleanTitle(line);
  for (const t of KNOWN_TITLES) {
    if (cleaned === t) return t;
    const a = normalizeForMatch(cleaned);
    const b = normalizeForMatch(t);
    if (a.length >= 10 && a === b) return t;
    if (a.length >= 12 && b.length >= 12 && a.slice(0, 20) === b.slice(0, 20) && Math.abs(cleaned.length - t.length) <= 6) {
      return t;
    }
  }
  return null;
}

function parseFreeformSongs(paras: string[]): DraftSong[] {
  const songs: DraftSong[] = [];
  let title: string | null = null;
  let sections: SectionOut[] = [];
  let current: SectionOut | null = null;
  let verseN = 0;

  const flushSong = () => {
    if (!title || !sections.length) {
      title = null;
      sections = [];
      current = null;
      verseN = 0;
      return;
    }
    // Renumber verses sequentially; keep first chorus only
    let v = 0;
    const renumbered = sections.map((s) => {
      if (s.type === 'verse') {
        v += 1;
        return { ...s, label: `Verse ${v}` };
      }
      return s;
    });
    const cleaned = preferOneChorus(
      renumbered
        .map((s) => ({ ...s, lines: s.lines.filter((l) => l.n.length > 0) }))
        .filter((s) => s.lines.length > 0),
    );
    if (cleaned.length) songs.push({ title: title.slice(0, 120), sections: cleaned });
    title = null;
    sections = [];
    current = null;
    verseN = 0;
  };

  const startSection = (labelRaw: string, type: SectionOut['type'], rest: string) => {
    let label = titleCaseLabel(labelRaw);
    if (type === 'chorus') label = 'Chorus';
    if (type === 'verse') {
      verseN += 1;
      label = `Verse ${verseN}`;
    }
    current = { type, label, lines: [] };
    sections.push(current);
    if (rest.trim()) addLyricLines(rest);
  };

  const addLyricLines = (raw: string) => {
    if (!current) return;
    for (const piece of splitLyricBlob(raw)) {
      const { n, x } = parseRepeatSuffix(piece);
      if (!n || n.length < 2) continue;
      if (/^merry\s*christmas/i.test(n)) continue;
      current.lines.push({ n, r: '', e: '', ...(x ? { x } : {}) });
    }
  };

  for (const raw of paras) {
    const known = matchKnownTitle(raw);
    // Exact/near title line (not a long lyric that merely starts with the title words)
    if (known && cleanTitle(raw).length <= known.length + 8) {
      if (title && sections.length) flushSong();
      title = known;
      current = null;
      continue;
    }

    const hm = raw.match(HEADER_RE);
    if (hm) {
      if (!title) title = 'Untitled';
      const label = hm[1]!;
      const type = inferType(label, hm[2]);
      const rest = hm[3] ?? '';
      startSection(label, type, rest);
      continue;
    }

    if (current) {
      addLyricLines(raw);
    } else if (title && /[\u0900-\u097F]/.test(raw)) {
      startSection('Verse 1', 'verse', raw);
    }
  }
  flushSong();
  return songs;
}

function loadExisting(): { slugs: Set<string>; titleKeys: Set<string>; maxTlbc: number; maxXmas: number } {
  const slugs = new Set<string>();
  const titleKeys = new Set<string>();
  let maxTlbc = 0;
  let maxXmas = 0;
  if (!existsSync(HI_DIR)) return { slugs, titleKeys, maxTlbc, maxXmas };
  for (const name of readdirSync(HI_DIR)) {
    if (!name.endsWith('.json')) continue;
    const slug = name.replace(/\.json$/, '');
    slugs.add(slug);
    const data = JSON.parse(readFileSync(join(HI_DIR, name), 'utf8')) as {
      title?: { native?: string };
      numbers?: { book: string; number: string }[];
    };
    if (data.title?.native) titleKeys.add(normalizeForMatch(data.title.native).slice(0, 24));
    for (const n of data.numbers ?? []) {
      if (n.book === 'TLBC') {
        const v = Number.parseInt(n.number, 10);
        if (!Number.isNaN(v) && v > maxTlbc) maxTlbc = v;
      }
      if (n.book === 'XMAS') {
        const v = Number.parseInt(n.number, 10);
        if (!Number.isNaN(v) && v > maxXmas) maxXmas = v;
      }
    }
  }
  return { slugs, titleKeys, maxTlbc, maxXmas };
}

function uniqueSlug(base: string, used: Set<string>): string {
  let s = base || 'song';
  if (!used.has(s)) {
    used.add(s);
    return s;
  }
  let i = 2;
  while (used.has(`${s}-${i}`)) i += 1;
  const out = `${s}-${i}`;
  used.add(out);
  return out;
}

async function main() {
  if (!existsSync(DOC)) {
    console.error(`Missing DOCX: ${DOC}`);
    process.exit(1);
  }

  const paras = await paragraphsFromDocx(DOC);
  const drafts = parseFreeformSongs(paras);
  const { slugs, titleKeys, maxTlbc, maxXmas } = loadExisting();
  let tlbc = maxTlbc;
  let xmas = maxXmas;

  const added: Array<{ slug: string; title: string; tlbc: number; xmas?: number }> = [];
  const skipped: Array<{ title: string; reason: string }> = [];

  for (const draft of drafts) {
    const key = normalizeForMatch(draft.title).slice(0, 24);
    if (key.length >= 8 && titleKeys.has(key)) {
      skipped.push({ title: draft.title, reason: 'duplicate-title' });
      continue;
    }
    const lineTotal = draft.sections.reduce((n, s) => n + s.lines.length, 0);
    if (lineTotal < 3) {
      skipped.push({ title: draft.title, reason: 'too-thin' });
      continue;
    }

    tlbc += 1;
    const slug = uniqueSlug(slugifyTitle(draft.title) || `tlbc-${tlbc}`, slugs);
    const tags = ['tlbc', 'bhajan', 'imported-docx'];
    const numbers: { book: string; number: string }[] = [{ book: 'TLBC', number: String(tlbc) }];
    let xmasNum: number | undefined;
    if (isChristmasTitle(draft.title, slug) || /christmas|जनम|आसमा से/i.test(draft.title)) {
      tags.push('christmas');
      xmas += 1;
      xmasNum = xmas;
      numbers.push({ book: 'XMAS', number: String(xmas) });
    }

    const hasChorus = draft.sections.some((s) => s.type === 'chorus' || s.type === 'refrain');
    const payload = {
      slug,
      numbers,
      title: { native: draft.title.slice(0, 120), roman: '', en: '' },
      aliases: [],
      sections: draft.sections,
      display: { chorusAfterEachVerse: hasChorus },
      author: { name: 'Unknown', born: null, died: null },
      composer: null,
      tune: null,
      year: null,
      bibleRefs: [],
      tags,
      rights: {
        status: 'licensed',
        basis: 'Used by The Lucknow Baptist Church',
        evidence: 'song.docx import',
        holder: 'The Lucknow Baptist Church',
        checkedBy: 'import-song-docx-new',
        checkedOn: TODAY,
      },
      layers: { roman: 'missing', en: 'missing' },
      source: { scan: 'song.docx', page: null },
      chords: null,
      media: { youtube: null },
      updated: TODAY,
      publish: true,
    };

    const outPath = join(HI_DIR, `${slug}.json`);
    if (!dryRun) {
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    }
    titleKeys.add(key);
    added.push({ slug, title: draft.title, tlbc, ...(xmasNum ? { xmas: xmasNum } : {}) });
  }

  const report = {
    dryRun,
    doc: DOC,
    parsed: drafts.length,
    added: added.length,
    skipped,
    songs: added,
  };
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

void main();
