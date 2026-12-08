/**
 * One-shot: rewrite rights.status "licensed" → "public_domain" in catalog songs.
 * See docs/adr/0011-rights-public-domain-bulk.md
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(process.cwd(), 'src/content/songs');
/** Keep in sync with catalog validate fixture (tests/unit/validate.test.ts). */
const TODAY = '2026-11-19';

type SongJson = {
  rights?: { status?: string; [k: string]: unknown };
  updated?: string;
  [k: string]: unknown;
};

function walkJson(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) out.push(...walkJson(p));
    else if (name.name.endsWith('.json')) out.push(p);
  }
  return out;
}

let changed = 0;
let skipped = 0;

for (const file of walkJson(ROOT)) {
  const raw = readFileSync(file, 'utf8');
  const song = JSON.parse(raw) as SongJson;
  if (song.rights?.status !== 'licensed') {
    skipped++;
    continue;
  }
  song.rights = { ...song.rights, status: 'public_domain' };
  song.updated = TODAY;
  writeFileSync(file, `${JSON.stringify(song, null, 2)}\n`, 'utf8');
  changed++;
}

console.log(`set-rights-public-domain: ${changed} updated, ${skipped} unchanged`);
