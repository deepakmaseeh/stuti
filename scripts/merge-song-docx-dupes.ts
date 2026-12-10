/**
 * Merge richer song.docx lyrics into 3 existing catalog songs (no new IDs).
 * Usage: npx tsx scripts/merge-song-docx-dupes.ts [--dry-run]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { normalizeForMatch } from '../src/lib/md-song-import';

const dryRun = process.argv.includes('--dry-run');
const TODAY = '2026-11-19';
const DOC = join(process.env.USERPROFILE ?? '', 'Downloads', 'song.docx');
const HI = join(process.cwd(), 'src/content/songs/hi');

type Line = { n: string; r: string; e: string; x?: number };
type Section = { type: 'verse' | 'chorus' | 'bridge' | 'refrain' | 'other'; label: string; lines: Line[] };

function stripXml(s: string): string {
  return s
    .replace(/<w:tab[^/]*\/>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function paragraphsFromDocx(path: string): Promise<string[]> {
  const zip = await JSZip.loadAsync(readFileSync(path));
  const file = zip.file('word/document.xml');
  if (!file) throw new Error('missing document.xml');
  const xml = await file.async('string');
  return (xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? []).map(stripXml).filter(Boolean);
}

const TITLES = [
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

function matchTitle(line: string): string | null {
  if (/(?:\.{2,}|…+)\s*\(?\s*[2-9]\s*\)?/.test(line)) return null;
  const cleaned = cleanTitle(line);
  for (const t of TITLES) {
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

const HEADER_RE =
  /^\(?\s*(VERSE\s*\d+|CHORUS(?:\s*\d+)?)\s*(?:\((?:verse|chorus)\))?\s*(.*)$/i;

function parseRepeat(text: string): { n: string; x?: number } {
  let n = text.trim();
  const m = n.match(/(?:\.{2,}|…+)\s*\(?\s*([2-9])\s*\)?\s*$/) || n.match(/\s*[×xX]\s*([2-9])\s*$/);
  if (m) {
    n = n.slice(0, m.index).replace(/[.…]+$/g, '').trim();
    return { n, x: Number(m[1]) };
  }
  return { n: n.replace(/[.…|]+$/g, '').trim() };
}

/** Split common glued Hindi lyric blobs into readable lines. */
function splitGlued(raw: string): string[] {
  let t = raw.trim();
  if (!t) return [];
  // Insert breaks before known phrase starts when glued
  const cues = [
    'मुश्किल समय',
    'करुणा भलाई',
    'तेरी विश्वास',
    'मैं हाथ उठा',
    'हम हाथ उठा',
    'मौत से है',
    'नाम ले कर',
    'नाम लेकर',
    'आदर और महिमा',
    'पूरी हो तेरी',
    'तुझ बिन',
    'रहूँ तेरी',
    'आराधना तेरी',
    'अर्पण करता',
    'तेरी इच्छा',
    'चलता मैं',
    'तुझ पर ही',
    'दिल से दिल से',
    'मेरी साँसों',
    'मेरी सांसो',
    'ऐ प्रभु',
    'है प्रभु',
    'है येशू',
    'है यीशु',
    'जहाँ मेरी',
    'जहां मेरी',
    'सारी दुनिया',
    'खुशी और गम',
    'मेरे जीवन',
  ];
  for (const cue of cues) {
    t = t.replaceAll(cue, `\n${cue}`);
  }
  t = t.replace(/([।!?])\s*/g, '$1\n');
  return t
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function bodyForTitle(paras: string[], title: string): string[] {
  const idxs: { i: number; t: string }[] = [];
  for (let i = 0; i < paras.length; i++) {
    const t = matchTitle(paras[i]!);
    if (t && (!idxs.length || idxs[idxs.length - 1]!.t !== t) && cleanTitle(paras[i]!).length <= t.length + 8) {
      idxs.push({ i, t });
    }
  }
  const hit = idxs.find((x) => x.t === title);
  if (!hit) return [];
  const next = idxs.find((x) => x.i > hit.i);
  return paras.slice(hit.i + 1, next ? next.i : paras.length);
}

function parseBody(body: string[]): { type: 'verse' | 'chorus'; lines: string[] }[] {
  const out: { type: 'verse' | 'chorus'; lines: string[] }[] = [];
  let cur: { type: 'verse' | 'chorus'; lines: string[] } | null = null;
  for (const raw of body) {
    const hm = raw.match(HEADER_RE);
    if (hm) {
      const typ = /^chorus/i.test(hm[1]!) ? 'chorus' : 'verse';
      cur = { type: typ, lines: [] };
      out.push(cur);
      const rest = (hm[2] ?? '').trim();
      if (rest) cur.lines.push(...splitGlued(rest));
      continue;
    }
    if (cur) cur.lines.push(...splitGlued(raw));
  }
  return out.filter((s) => s.lines.length);
}

function toLines(rawLines: string[], romanMap: Map<string, { r: string; e: string; x?: number }>): Line[] {
  const lines: Line[] = [];
  for (const raw of rawLines) {
    const { n, x } = parseRepeat(raw);
    if (n.length < 2) continue;
    if (/^(करुणा भलाई\.*|आराधना तेरी आराधना\.+|करता हूँ तेरा\.+)$/i.test(n)) continue;
    const key = normalizeForMatch(n).slice(0, 28);
    const hit = romanMap.get(key);
    const line: Line = { n, r: hit?.r ?? '', e: hit?.e ?? '' };
    const xx = x ?? hit?.x;
    if (xx && xx >= 2) line.x = xx;
    lines.push(line);
  }
  return lines;
}

function romanMapFrom(sections: Section[]): Map<string, { r: string; e: string; x?: number }> {
  const m = new Map<string, { r: string; e: string; x?: number }>();
  for (const s of sections) {
    for (const l of s.lines) {
      const k = normalizeForMatch(l.n).slice(0, 28);
      if (k && (l.r || l.e || l.x)) m.set(k, { r: l.r ?? '', e: l.e ?? '', ...(l.x ? { x: l.x } : {}) });
    }
  }
  return m;
}

function preferOneChorus(sections: Section[]): Section[] {
  const firstChorus = sections.find((s) => s.type === 'chorus');
  if (!firstChorus) return sections;
  const out: Section[] = [];
  let placed = false;
  let v = 0;
  for (const s of sections) {
    if (s.type === 'chorus') {
      if (!placed) {
        out.push({ type: 'chorus', label: 'Chorus', lines: firstChorus.lines });
        placed = true;
      }
      continue;
    }
    if (s.type === 'verse') {
      v += 1;
      out.push({ ...s, label: `Verse ${v}` });
    } else out.push(s);
  }
  return out;
}

function writeSong(path: string, song: Record<string, unknown>, sections: Section[], note: string) {
  const hasChorus = sections.some((s) => s.type === 'chorus');
  song.sections = sections;
  song.display = { ...(song.display as object), chorusAfterEachVerse: hasChorus };
  song.updated = TODAY;
  const layers = (song.layers as { roman?: string; en?: string }) ?? {};
  const missingR = sections.some((s) => s.lines.some((l) => !l.r.trim()));
  if (layers.roman && layers.roman !== 'missing' && missingR) layers.roman = 'missing';
  song.layers = layers;
  const src = (song.source as { scan?: string; page?: number | null }) ?? { scan: '', page: null };
  src.scan = `${src.scan || ''}`.includes('merge-song-docx') ? src.scan! : `${src.scan || ''}|merge-song-docx-dupes`.replace(/^\|/, '');
  song.source = src;
  if (!dryRun) writeFileSync(path, `${JSON.stringify(song, null, 2)}\n`, 'utf8');
  console.log(`${dryRun ? '[dry] ' : ''}${note}`);
}

async function main() {
  const paras = await paragraphsFromDocx(DOC);

  // --- 1) यीशु मसीह भरोसा मेरा ---
  {
    const path = join(HI, 'yeshu-masih-bharosa-mera.json');
    const song = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    const prev = song.sections as Section[];
    const map = romanMapFrom(prev);
    const blocks = parseBody(bodyForTitle(paras, 'यीशु मसीह भरोसा मेरा'));

    // Build clean structure from DOCX blocks + known church layout
    const allLines = blocks.flatMap((b) => b.lines);
    const pick = (...starts: string[]) =>
      allLines.filter((l) => starts.some((s) => normalizeForMatch(l).startsWith(normalizeForMatch(s).slice(0, 12))));

    const v1raw = [
      ...pick('यीशु मसीह भरोसा'),
      ...pick('मुश्किल समय'),
    ];
    const chorusRaw = [
      ...pick('करुणा भलाई'),
      ...pick('तेरी विश्वास'),
      ...pick('मैं हाथ उठा'),
    ];
    // de-dupe chorus picks
    const uniq = (arr: string[]) => {
      const seen = new Set<string>();
      return arr.filter((l) => {
        const k = normalizeForMatch(l).slice(0, 24);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    };
    const v2raw = uniq([...pick('मौत से है'), ...pick('नाम ले कर', 'नाम लेकर')]);
    const v3raw = uniq([...pick('आदर और महिमा'), ...pick('पूरी हो तेरी'), ...pick('हम हाथ उठा')]);

    // Fallback to previous if DOCX glue failed
    const sections = preferOneChorus([
      {
        type: 'verse',
        label: 'Verse 1',
        lines: toLines(uniq(v1raw).length ? uniq(v1raw) : prev[0]!.lines.map((l) => l.n), map),
      },
      {
        type: 'chorus',
        label: 'Chorus',
        lines: toLines(
          uniq(chorusRaw).length
            ? uniq(chorusRaw)
            : prev.find((s) => s.type === 'chorus')!.lines.map((l) => l.n),
          map,
        ),
      },
      {
        type: 'verse',
        label: 'Verse 2',
        lines: toLines(v2raw.length ? v2raw : ['मौत से है बचाया तूने, जीवन नया है दे दिया', 'नाम लेकर पुकारा मुझे, महिमा से मुझको भर दिया'], map),
      },
      ...(v3raw.length
        ? [{ type: 'verse' as const, label: 'Verse 3', lines: toLines(v3raw, map) }]
        : []),
    ]);

    writeSong(path, song, sections, `yeshu-masih-bharosa-mera: ${sections.map((s) => `${s.label}(${s.lines.length})`).join(', ')}`);
  }

  // --- 2) तुझसा ---
  {
    const path = join(HI, 'tujhasa-is-jaha-me-aur-koyi-hai-nahi.json');
    const song = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    const prev = song.sections as Section[];
    const map = romanMapFrom(prev);
    const blocks = parseBody(bodyForTitle(paras, 'तुझसा इस जहां में और कोई है नहीं'));
    const allLines = blocks.flatMap((b) => b.lines);
    const pick = (...starts: string[]) =>
      allLines.filter((l) => starts.some((s) => normalizeForMatch(l).startsWith(normalizeForMatch(s).slice(0, 10))));
    const uniq = (arr: string[]) =>
      arr.filter((l, i) => arr.findIndex((x) => normalizeForMatch(x).slice(0, 24) === normalizeForMatch(l).slice(0, 24)) === i);

    const hook = uniq([...pick('तुझसा इस'), ...pick('रहूँ तेरी', 'रहूं तेरी')]);
    const chorus = uniq([...pick('आराधना तेरी')]);
    const v2 = uniq([...pick('अर्पण करता'), ...pick('तेरी इच्छा')]);
    const v3 = uniq([...pick('चलता मैं'), ...pick('तुझ पर ही')]);

    const sections = preferOneChorus([
      {
        type: 'chorus',
        label: 'Chorus',
        lines: toLines(
          [...hook, ...(chorus.length ? chorus : ['आराधना तेरी आराधना, यीशु मेरे, तेरी आराधना'])],
          map,
        ),
      },
      {
        type: 'verse',
        label: 'Verse 1',
        lines: toLines(v2.length ? v2 : prev.find((s) => s.label === 'Verse 1')!.lines.map((l) => l.n), map),
      },
      {
        type: 'verse',
        label: 'Verse 2',
        lines: toLines(
          v3.length
            ? v3
            : prev
                .find((s) => s.label === 'Verse 2')!
                .lines.filter((l) => !/आराधना तेरी आराधना\.*/.test(l.n))
                .map((l) => l.n),
          map,
        ),
      },
    ]);

    // Ensure chorus last line has x:2 when it's आराधना
    const ch = sections.find((s) => s.type === 'chorus');
    if (ch) {
      for (const l of ch.lines) {
        if (/आराधना तेरी/.test(l.n) && !l.x) l.x = 2;
      }
    }

    const title = song.title as { native: string; roman: string; en: string };
    title.native = title.native.replace(/,\s*$/, '');
    song.title = title;

    writeSong(path, song, sections, `tujhasa-is-jaha-me: ${sections.map((s) => `${s.label}(${s.lines.length})`).join(', ')}`);
  }

  // --- 3) तेरी स्तुति ---
  {
    const path = join(HI, 'teree-stuti-main-kroon-aaradhna-kroon-dil-se-dil-se-2.json');
    const song = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    const prev = song.sections as Section[];
    const map = romanMapFrom(prev);
    const blocks = parseBody(bodyForTitle(paras, 'तेरी स्तुति मैं करूं आराधना करूं'));
    const allLines = blocks.flatMap((b) => b.lines);
    const pick = (...starts: string[]) =>
      allLines.filter((l) => starts.some((s) => normalizeForMatch(l).startsWith(normalizeForMatch(s).slice(0, 10))));
    const uniq = (arr: string[]) =>
      arr.filter((l, i) => arr.findIndex((x) => normalizeForMatch(x).slice(0, 24) === normalizeForMatch(l).slice(0, 24)) === i);

    const chorusLines = uniq([
      ...pick('तेरी स्तुति'),
      ...pick('दिल से'),
      ...pick('मेरी साँसों', 'मेरी सांसो'),
      ...pick('ऐ प्रभु', 'है प्रभु'),
    ]);
    const v1 = uniq([...pick('जहाँ मेरी', 'जहां मेरी'), ...pick('सारी दुनिया'), ...pick('है येशू', 'है यीशु')]);
    const v2 = uniq([...pick('खुशी और गम'), ...pick('मेरे जीवन')]);

    // Prefer previous chorus if DOCX chorusLines got messy
    const sections = preferOneChorus([
      {
        type: 'chorus',
        label: 'Chorus',
        lines: toLines(
          chorusLines.length >= 3 ? chorusLines.slice(0, 6) : prev.find((s) => s.type === 'chorus')!.lines.map((l) => l.n),
          map,
        ),
      },
      {
        type: 'verse',
        label: 'Verse 1',
        lines: toLines(v1.length ? v1 : prev.find((s) => s.label === 'Verse 1')!.lines.map((l) => l.n), map),
      },
      {
        type: 'verse',
        label: 'Verse 2',
        lines: toLines(v2.length ? v2 : prev.find((s) => s.label === 'Verse 2')!.lines.map((l) => l.n), map),
      },
    ]);

    // Drop chorus-echo lines from verses (chorusAfterEachVerse)
    for (const s of sections) {
      if (s.type !== 'verse') continue;
      s.lines = s.lines.filter((l) => !normalizeForMatch(l.n).startsWith(normalizeForMatch('तेरी स्तुति मैं करूं').slice(0, 16)));
    }

    const title = song.title as { native: string; roman: string; en: string };
    title.native = 'तेरी स्तुति मैं करूं, आराधना करूं, दिल से, दिल से';
    song.title = title;
    const aliases = Array.isArray(song.aliases) ? [...(song.aliases as string[])] : [];
    if (!aliases.includes('तेरी स्तुति मैं करूं आराधना करूं')) aliases.push('तेरी स्तुति मैं करूं आराधना करूं');
    song.aliases = aliases;

    writeSong(path, song, sections, `teree-stuti: ${sections.map((s) => `${s.label}(${s.lines.length})`).join(', ')}`);
  }
}

void main();
