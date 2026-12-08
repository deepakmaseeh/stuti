/**
 * Apply shortened titles from the all-songs Word export.
 * Source: docs/source/Stuti-all-songs-short-titles.docx
 * Pattern: ID: {lang-slug} → book line → short title line
 *
 * Usage: npx tsx scripts/apply-short-titles-from-docx.ts [--dry-run]
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';

const DOC = join(process.cwd(), 'docs/source/Stuti-all-songs-short-titles.docx');
const SONGS = join(process.cwd(), 'src/content/songs');
const dryRun = process.argv.includes('--dry-run');
/** Keep in sync with catalog validate fixture (tests/unit/validate.test.ts). */
const TODAY = '2026-11-19';

function stripXml(s: string): string {
  return s
    .replace(/<w:tab[^/]*\/>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extract plain paragraph texts from word/document.xml */
async function paragraphsFromDocx(path: string): Promise<string[]> {
  const zip = await JSZip.loadAsync(readFileSync(path));
  const file = zip.file('word/document.xml');
  if (!file) throw new Error('word/document.xml missing in docx');
  const xml = await file.async('string');
  const paras = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? [];
  return paras.map(stripXml).filter(Boolean);
}

function parseShortTitles(paras: string[]): Map<string, string> {
  const map = new Map<string, string>();
  const idRe = /^ID:\s*([a-z]{2}-[a-z0-9-]+)$/i;
  const bookRe = /^(SS|TLBC|TLBE|XMAS)\s+\S+/i;

  for (let i = 0; i < paras.length; i++) {
    const m = paras[i]!.match(idRe);
    if (!m) continue;
    const id = m[1]!.toLowerCase();
    // Skip book line(s), take next non-empty as short title
    let j = i + 1;
    while (j < paras.length && bookRe.test(paras[j]!)) j++;
    const title = paras[j];
    if (!title || /^Song \d+ of/i.test(title) || idRe.test(title) || /^Rights:/i.test(title)) {
      continue;
    }
    if (/^(VERSE|CHORUS|REFRAIN|BRIDGE)\b/i.test(title)) continue;
    if (!map.has(id)) map.set(id, title);
  }
  return map;
}

function walkJson(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) out.push(...walkJson(p));
    else if (name.name.endsWith('.json')) out.push(p);
  }
  return out;
}

type SongJson = {
  title: { native: string; roman?: string; en?: string };
  aliases?: string[];
  updated?: string;
  [k: string]: unknown;
};

function displayTitle(song: SongJson, lang: string): { field: 'native' | 'en'; value: string } {
  if (lang === 'en') {
    const en = (song.title.en ?? '').trim();
    if (en) return { field: 'en', value: en };
  }
  return { field: 'native', value: song.title.native };
}

function graphemeLen(s: string): number {
  return [...s.normalize('NFC')].length;
}

async function main() {
  if (!existsSync(DOC)) {
    console.error(`Missing ${DOC}`);
    process.exit(1);
  }

  const shortById = parseShortTitles(await paragraphsFromDocx(DOC));
  console.log(`Parsed ${shortById.size} short titles from docx`);

  let updated = 0;
  let skippedEqual = 0;
  let skippedLongerOrEqual = 0;
  let skippedMissing = 0;
  let missingInDoc = 0;

  const files = walkJson(SONGS);
  for (const file of files) {
    const rel = file.slice(SONGS.length + 1).replace(/\\/g, '/'); // hi/slug.json
    const [lang, name] = rel.split('/');
    if (!lang || !name?.endsWith('.json')) continue;
    const id = `${lang}-${name.replace(/\.json$/, '')}`;
    const short = shortById.get(id);
    if (!short) {
      missingInDoc++;
      continue;
    }

    const song = JSON.parse(readFileSync(file, 'utf8')) as SongJson;
    const { field, value: current } = displayTitle(song, lang);
    const curLen = graphemeLen(current);
    const shortLen = graphemeLen(short);

    if (short.normalize('NFC') === current.normalize('NFC')) {
      skippedEqual++;
      continue;
    }
    if (shortLen >= curLen) {
      skippedLongerOrEqual++;
      continue;
    }

    const aliases = Array.isArray(song.aliases) ? [...song.aliases] : [];
    if (current && !aliases.includes(current)) aliases.push(current);

    song.title = { ...song.title, [field]: short };
    song.aliases = aliases;
    song.updated = TODAY;
    updated++;
    if (!dryRun) writeFileSync(file, `${JSON.stringify(song, null, 2)}\n`, 'utf8');
  }

  for (const id of shortById.keys()) {
    const [lang, ...rest] = id.split('-');
    const slug = rest.join('-');
    const path = join(SONGS, lang!, `${slug}.json`);
    if (!existsSync(path)) skippedMissing++;
  }

  console.log(
    JSON.stringify(
      {
        dryRun,
        updated,
        skippedEqual,
        skippedNotShorter: skippedLongerOrEqual,
        songsWithoutDocTitle: missingInDoc,
        docIdsMissingFile: skippedMissing,
      },
      null,
      2,
    ),
  );
}

void main();
