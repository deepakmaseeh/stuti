/**
 * List Hindi songs with no chorus/refrain and chorusAfterEachVerse !== true.
 * Usage: npx tsx scripts/list-hi-no-chorus.ts
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(process.cwd(), 'src/content/songs/hi');

type SongJson = {
  slug?: string;
  title?: { native?: string; roman?: string; en?: string };
  numbers?: { book?: string; number?: string | number }[];
  sections?: { type?: string }[];
  display?: { chorusAfterEachVerse?: boolean };
};

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) out.push(...walk(p));
    else if (name.name.endsWith('.json')) out.push(p);
  }
  return out;
}

type Row = {
  slug: string;
  title: string;
  numbers: string;
  book: string;
  number: string;
};

const rows: Row[] = [];

for (const file of walk(ROOT)) {
  const song = JSON.parse(readFileSync(file, 'utf8')) as SongJson;
  const hasChorus = (song.sections ?? []).some((s) => s.type === 'chorus' || s.type === 'refrain');
  const flag = song.display?.chorusAfterEachVerse === true;
  if (hasChorus || flag) continue;

  const slug = song.slug ?? file.replace(/\.json$/, '').split(/[/\\]/).pop()!;
  const title = song.title?.native || song.title?.roman || song.title?.en || slug;
  const nums = song.numbers ?? [];
  const numberLabel = nums.length
    ? nums.map((n) => (n.number != null && String(n.number) !== '' ? `${n.book} ${n.number}` : String(n.book ?? ''))).join(', ')
    : '(no number)';
  const first = nums[0];
  rows.push({
    slug,
    title,
    numbers: numberLabel,
    book: String(first?.book ?? ''),
    number: String(first?.number ?? ''),
  });
}

rows.sort((a, b) => {
  if (a.book !== b.book) return a.book.localeCompare(b.book);
  const ai = parseInt(a.number, 10);
  const bi = parseInt(b.number, 10);
  if (!Number.isNaN(ai) && !Number.isNaN(bi) && ai !== bi) return ai - bi;
  return a.number.localeCompare(b.number) || a.slug.localeCompare(b.slug);
});

const exportDir = join(process.cwd(), 'docs/exports');
mkdirSync(exportDir, { recursive: true });

const md = [
  '# Hindi songs without chorus',
  '',
  'No `chorus`/`refrain` section, and `display.chorusAfterEachVerse` is not `true`.',
  '',
  `Generated: ${new Date().toISOString().slice(0, 10)}`,
  '',
  `Count: **${rows.length}**`,
  '',
  '| # | Book / number | Title | Slug |',
  '|---:|---|---|---|',
  ...rows.map(
    (r, i) =>
      `| ${i + 1} | ${r.numbers} | ${r.title.replace(/\|/g, '/')} | \`${r.slug}\` |`,
  ),
  '',
].join('\n');

const mdPath = join(exportDir, 'hi-songs-without-chorus.md');
writeFileSync(mdPath, md, 'utf8');

const csv = [
  'book_number,title,slug',
  ...rows.map((r) => `${JSON.stringify(r.numbers)},${JSON.stringify(r.title)},${r.slug}`),
].join('\n');
writeFileSync(join(exportDir, 'hi-songs-without-chorus.csv'), `${csv}\n`, 'utf8');

console.log(`count=${rows.length}`);
console.log(`wrote ${mdPath}`);
for (const r of rows) {
  console.log(`${r.numbers}\t${r.title}\t${r.slug}`);
}
