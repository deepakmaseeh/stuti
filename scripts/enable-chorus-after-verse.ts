/**
 * One-shot content fix: set display.chorusAfterEachVerse = true on every song
 * that has a chorus/refrain section (lyrics stay compact; PPT/Present expand full chorus).
 *
 * Usage: npx tsx scripts/enable-chorus-after-verse.ts [--dry-run]
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(process.cwd(), 'src/content/songs');
const dryRun = process.argv.includes('--dry-run');

type SongJson = {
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

let scanned = 0;
let already = 0;
let enabled = 0;
let noChorus = 0;

for (const file of walk(ROOT)) {
  scanned++;
  const raw = readFileSync(file, 'utf8');
  const song = JSON.parse(raw) as SongJson;
  const hasChorus = (song.sections ?? []).some((s) => s.type === 'chorus' || s.type === 'refrain');
  if (!hasChorus) {
    noChorus++;
    continue;
  }
  if (song.display?.chorusAfterEachVerse === true) {
    already++;
    continue;
  }
  song.display = { ...(song.display ?? {}), chorusAfterEachVerse: true };
  enabled++;
  if (!dryRun) {
    writeFileSync(file, `${JSON.stringify(song, null, 2)}\n`, 'utf8');
  }
}

console.log(
  JSON.stringify(
    {
      dryRun,
      scanned,
      noChorus,
      alreadyTrue: already,
      enabled,
    },
    null,
    2,
  ),
);
