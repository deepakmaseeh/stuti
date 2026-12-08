/**
 * Export all unique published songs to a Word file — one song per page.
 * Usage: npx tsx --env-file-if-exists=.env scripts/export-songs-docx.ts
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import {
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
  BorderStyle,
} from 'docx';
import { isPublishable, langOf } from '../src/lib/songs';
import { SongSchema, songIdFromPath, type Song } from '../src/lib/schema';

const ROOT = join('src', 'content', 'songs');
const OUT = join('docs', 'exports', 'Stuti-all-songs.docx');
const includeDemo = process.env.PUBLIC_INCLUDE_DEMO === 'true';

function walkJson(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkJson(p, out);
    else if (name.endsWith('.json')) out.push(p);
  }
  return out;
}

function loadSongs(): Song[] {
  const songs: Song[] = [];
  for (const file of walkJson(ROOT)) {
    const rel = relative(ROOT, file);
    const id = songIdFromPath(rel);
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const parsed = SongSchema.safeParse(raw);
    if (!parsed.success) {
      console.warn(`skip invalid ${rel}`);
      continue;
    }
    const song: Song = { ...parsed.data, id, lang: langOf(id) };
    if (!isPublishable(song, includeDemo)) continue;
    songs.push(song);
  }
  return songs;
}

function normTitle(s: string): string {
  return s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function firstLineKey(song: Song): string {
  const line = song.sections[0]?.lines[0]?.n ?? '';
  return normTitle(line);
}

function dedupe(songs: Song[]): { kept: Song[]; skipped: Array<{ id: string; reason: string }> } {
  const byId = new Map<string, Song>();
  for (const s of songs) byId.set(s.id, s);

  const kept: Song[] = [];
  const skipped: Array<{ id: string; reason: string }> = [];
  const seenContent = new Map<string, string>(); // title|firstLine → id

  const sorted = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  for (const s of sorted) {
    const key = `${normTitle(s.title.native)}|${firstLineKey(s)}`;
    const prior = seenContent.get(key);
    if (prior) {
      skipped.push({ id: s.id, reason: `duplicate of ${prior} (same title + first line)` });
      continue;
    }
    seenContent.set(key, s.id);
    kept.push(s);
  }
  return { kept, skipped };
}

function bookSortKey(song: Song): string {
  const n = song.numbers[0];
  if (!n) return `zzz|${song.id}`;
  const num = Number(n.number);
  const pad = Number.isFinite(num) ? String(num).padStart(5, '0') : n.number.padStart(8, '0');
  return `${n.book.toUpperCase()}|${pad}|${song.id}`;
}

function songBlocks(song: Song, index: number, total: number): Paragraph[] {
  const nums = song.numbers.map((n) => `${n.book} ${n.number}`).join(' · ');
  const out: Paragraph[] = [];

  out.push(
    new Paragraph({
      children: [
        new TextRun({
          text: `Song ${index} of ${total}`,
          size: 18,
          color: '666666',
          font: 'Calibri',
        }),
      ],
      spacing: { after: 60 },
    }),
  );

  out.push(
    new Paragraph({
      children: [
        new TextRun({
          text: `ID: ${song.id}`,
          size: 18,
          color: '666666',
          font: 'Consolas',
        }),
      ],
      spacing: { after: 60 },
    }),
  );

  if (nums) {
    out.push(
      new Paragraph({
        children: [
          new TextRun({
            text: nums,
            bold: true,
            size: 22,
            color: '9B1D20',
            font: 'Calibri',
          }),
        ],
        spacing: { after: 120 },
      }),
    );
  }

  out.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [
        new TextRun({
          text: song.title.native,
          bold: true,
          size: 32,
          font: 'Nirmala UI',
        }),
      ],
      spacing: { after: 80 },
    }),
  );

  if (song.title.roman?.trim()) {
    out.push(
      new Paragraph({
        children: [
          new TextRun({
            text: song.title.roman,
            italics: true,
            size: 22,
            color: '555555',
            font: 'Calibri',
          }),
        ],
        spacing: { after: 40 },
      }),
    );
  }
  if (song.title.en?.trim() && song.title.en !== song.title.roman) {
    out.push(
      new Paragraph({
        children: [
          new TextRun({
            text: song.title.en,
            size: 20,
            color: '555555',
            font: 'Calibri',
          }),
        ],
        spacing: { after: 80 },
      }),
    );
  }

  if (song.aliases?.length) {
    out.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Aliases: ${song.aliases.join('; ')}`,
            size: 18,
            color: '777777',
            font: 'Calibri',
          }),
        ],
        spacing: { after: 160 },
      }),
    );
  }

  for (const sec of song.sections) {
    out.push(
      new Paragraph({
        children: [
          new TextRun({
            text: sec.label.toUpperCase(),
            bold: true,
            size: 20,
            color: '9B1D20',
            font: 'Calibri',
          }),
          new TextRun({
            text: `  (${sec.type})`,
            size: 16,
            color: '888888',
            font: 'Calibri',
          }),
        ],
        spacing: { before: 200, after: 80 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 6, color: 'DDDDDD', space: 4 },
        },
      }),
    );

    for (const line of sec.lines) {
      const suffix = line.x && line.x > 1 ? `  ×${line.x}` : '';
      out.push(
        new Paragraph({
          children: [
            new TextRun({
              text: line.n + suffix,
              size: 24,
              font: 'Nirmala UI',
            }),
          ],
          spacing: { after: 40 },
        }),
      );
      if (line.r?.trim()) {
        out.push(
          new Paragraph({
            children: [
              new TextRun({
                text: line.r,
                italics: true,
                size: 18,
                color: '666666',
                font: 'Calibri',
              }),
            ],
            spacing: { after: 20 },
          }),
        );
      }
      if (line.e?.trim()) {
        out.push(
          new Paragraph({
            children: [
              new TextRun({
                text: line.e,
                size: 18,
                color: '666666',
                font: 'Calibri',
              }),
            ],
            spacing: { after: 40 },
          }),
        );
      }
    }
  }

  out.push(
    new Paragraph({
      children: [
        new TextRun({
          text: `Rights: ${song.rights.status}${song.rights.holder ? ` · ${song.rights.holder}` : ''} · Updated ${song.updated}`,
          size: 16,
          color: '888888',
          font: 'Calibri',
        }),
      ],
      spacing: { before: 280 },
    }),
  );

  return out;
}

async function main() {
  const publishable = loadSongs();
  const { kept, skipped } = dedupe(publishable);
  kept.sort((a, b) => bookSortKey(a).localeCompare(bookSortKey(b)));

  const children: Paragraph[] = [];

  // Cover / index page
  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      children: [new TextRun({ text: 'Stuti — All Songs', bold: true, size: 48, font: 'Calibri' })],
      spacing: { after: 200 },
    }),
  );
  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: `Unique published songs: ${kept.length} · Skipped duplicates: ${skipped.length} · Generated ${new Date().toISOString().slice(0, 10)}`,
          size: 22,
          font: 'Calibri',
        }),
      ],
      spacing: { after: 200 },
    }),
  );
  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: 'How to use: edit lyrics here, then tell Stuti which song ID to update. Each song starts on a new page. Keep the ID line.',
          size: 20,
          font: 'Calibri',
          italics: true,
        }),
      ],
      spacing: { after: 320 },
    }),
  );

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: 'Contents (by book number)', bold: true, size: 28 })],
      spacing: { after: 160 },
    }),
  );

  for (let i = 0; i < kept.length; i++) {
    const s = kept[i]!;
    const nums = s.numbers.map((n) => `${n.book} ${n.number}`).join(', ');
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `${i + 1}. `, size: 18, font: 'Calibri' }),
          new TextRun({ text: nums ? `${nums} — ` : '', bold: true, size: 18, font: 'Calibri' }),
          new TextRun({ text: s.title.native, size: 18, font: 'Nirmala UI' }),
          new TextRun({ text: `  [${s.id}]`, size: 14, color: '888888', font: 'Consolas' }),
        ],
        spacing: { after: 40 },
      }),
    );
  }

  if (skipped.length) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun({ text: 'Skipped duplicates', bold: true })],
        spacing: { before: 280, after: 120 },
      }),
    );
    for (const sk of skipped) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${sk.id}: ${sk.reason}`, size: 16, color: '666666', font: 'Consolas' }),
          ],
        }),
      );
    }
  }

  // Songs — each on a new page
  for (let i = 0; i < kept.length; i++) {
    children.push(
      new Paragraph({
        children: [new PageBreak()],
      }),
    );
    children.push(...songBlocks(kept[i]!, i + 1, kept.length));
  }

  const doc = new Document({
    creator: 'Stuti',
    title: 'Stuti — All Songs',
    description: 'Deduplicated published song catalog for correction',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 }, // 0.5"
          },
        },
        children,
      },
    ],
  });

  const buf = await Packer.toBuffer(doc);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, buf);

  const report = {
    out: OUT,
    published: publishable.length,
    unique: kept.length,
    skippedDuplicates: skipped.length,
    skipped,
  };
  writeFileSync(OUT.replace(/\.docx$/, '-report.json'), JSON.stringify(report, null, 2));
  console.log(`Wrote ${OUT}`);
  console.log(`Unique songs: ${kept.length} (from ${publishable.length} published; skipped ${skipped.length} duplicates)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
