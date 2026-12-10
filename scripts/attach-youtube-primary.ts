/**
 * Attach primary YouTube URLs to songs by oEmbed title fuzzy-match.
 * Prefers newly imported songs (tags includes imported-docx), then catalog.
 *
 * Usage:
 *   npx tsx scripts/attach-youtube-primary.ts --dry-run
 *   npx tsx scripts/attach-youtube-primary.ts
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { normalizeForMatch, romanizeDevanagari, slugifyTitle } from '../src/lib/md-song-import';
import type { MediaItem } from '../src/lib/schema';

const SONGS = join(process.cwd(), 'src/content/songs');
const REPORT = join(process.cwd(), 'docs/exports/youtube-primary-attach-report.json');
const dryRun = process.argv.includes('--dry-run');
/** Keep in sync with catalog validate fixture (tests/unit/validate.test.ts). */
const TODAY = '2026-11-19';

const PRIMARY_URLS = [
  'https://youtu.be/no90rrvy3tg?si=wq5kKFCma9DU8NNS',
  'https://youtu.be/GSM3qsQ8P6A?si=KEzBi2VPXv7sEoTE',
  'https://youtu.be/i_WakhnAvPg?si=ag38giyfAntrex_F',
  'https://youtu.be/R9nYbFJaxI8?si=3uP4YubUR7d-QrbE',
  'https://youtu.be/0T8NnR21s0Q?si=cfB4zW0LQGMpE_yj',
  'https://youtu.be/getozwPDpNc?si=XOZGV8ZID_wpBSPQ',
  'https://youtu.be/3MhXoCOO_Rk?si=iYV8QNez-Qw4blf_',
  'https://youtu.be/SC_oL9Rl99Q?si=nRAk3Ya3K5TcmhYO',
  'https://youtu.be/eCmtObKBNUA?si=fMXMVTY5yoPFclDn',
  'https://youtu.be/9Gn2j7WGTyM?si=T4H07HhwMtc3zH5x',
  'https://youtu.be/eGXLYpZNd2I?si=QjJsfhNR2BIrEaln',
  'https://youtu.be/YYUH0Chiiis?si=QWME0vB6A2NR4LmC',
  'https://youtu.be/aoY40UJfZVk?si=CRt3A1tfvkioB-kA',
  'https://youtu.be/tZzNkRhv3xk?si=fgRpQv6oMaWxeyB5',
  'https://youtu.be/G7GexyQ-EY0?si=_yRUJwAG5F9BEFnZ',
  'https://youtu.be/W-0MveA4Pug?si=V7g5u7gH_iVKEVjk',
  'https://youtu.be/crZeBjYu3jg?si=d8VQ9DZSUWR8OdCb',
  'https://youtu.be/VDVb7oNLvTA?si=CY7rNJ9P_xgmZ69l',
  'https://youtu.be/qSKwCgMNK6U?si=HSgS-GSS3MOeLzER',
  'https://youtu.be/KjsNst71igU?si=swjVQPcp5v8Ox0wS',
  'https://youtu.be/DJBLEc7nDBU?si=g6hvvGr2jAgWpgOe',
  'https://youtu.be/BZh1tOEpucA?si=q8xQx3DUs27nuBIo',
  'https://youtu.be/Eo7o053vrj8?si=sAFKRfslSUx_uq4B',
];

function youtubeIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace(/^\//, '').slice(0, 11);
      return /^[\w-]{11}$/.test(id) ? id : null;
    }
    const v = u.searchParams.get('v');
    if (v && /^[\w-]{11}$/.test(v)) return v;
    const m = u.pathname.match(/\/(?:embed|shorts)\/([\w-]{11})/);
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}

function walkJson(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkJson(p, out);
    else if (name.endsWith('.json')) out.push(p);
  }
  return out;
}

type SongRow = {
  path: string;
  id: string;
  titleNative: string;
  aliases: string[];
  firstLine: string;
  tags: string[];
  media: MediaItem[] | { youtube: string | null };
  prefer: boolean;
};

function asMediaArray(media: SongRow['media']): MediaItem[] {
  if (Array.isArray(media)) return media;
  if (media?.youtube && /^[\w-]{11}$/.test(media.youtube)) {
    return [
      {
        youtubeId: media.youtube,
        start: 0,
        kind: 'lyric',
        title: 'Video',
        status: 'ok',
      },
    ];
  }
  return [];
}

function loadSongs(): SongRow[] {
  const rows: SongRow[] = [];
  for (const file of walkJson(SONGS)) {
    const rel = relative(SONGS, file).replace(/\\/g, '/');
    const id = rel.replace(/\.json$/, '').replace('/', '-');
    const raw = JSON.parse(readFileSync(file, 'utf8')) as {
      title?: { native?: string };
      aliases?: string[];
      sections?: { lines?: { n?: string }[] }[];
      tags?: string[];
      media?: SongRow['media'];
    };
    const tags = raw.tags ?? [];
    rows.push({
      path: file,
      id,
      titleNative: raw.title?.native ?? '',
      aliases: raw.aliases ?? [],
      firstLine: raw.sections?.[0]?.lines?.[0]?.n ?? '',
      tags,
      media: raw.media ?? { youtube: null },
      prefer: tags.includes('imported-docx'),
    });
  }
  return rows;
}

/** Curated youtubeId → song id for Bridge Music / English titles that won't fuzzy-match Devanagari. */
const CURATED: Record<string, string> = {
  no90rrvy3tg: 'hi-tere-pnkho-men-chngaee-hai', // Virasat / चंगाई विरासत
  GSM3qsQ8P6A: 'hi-sare-jhan-ka-badshah', // Haazir
  i_WakhnAvPg: 'hi-vishvasyogy-prmeshvr-hai-tu', // Wafadar
  R9nYbFJaxI8: 'hi-yeshu-masih-bharosa-mera', // Haath Uthaakar Gaoonga
  '0T8NnR21s0Q': 'hi-toone-kiya-khalee-apne-aap-ko', // Tu Raj Kare
  '9Gn2j7WGTyM': 'hi-yhova-raja-hai-samrth-se-bhra', // Sadaa Raja
  eGXLYpZNd2I: 'hi-nirjl-desh-men-ndiyan-bhaega', // Kuch Naya
  YYUH0Chiiis: 'hi-tere-koe-khane-se', // Changa
  aoY40UJfZVk: 'hi-shara-mujhko-chahiye-shara-de-mujhe-khuda', // Mera Sahara
  tZzNkRhv3xk: 'hi-narajgee-men-kre-too-deree', // Teri Daya
  'W-0MveA4Pug': 'hi-chak-pr-apnee-rkh-mujhe', // Chaak Par
  crZeBjYu3jg: 'hi-dil-se-aaradhna-kroo-main', // Dil Se Aradhana
  VDVb7oNLvTA: 'hi-tujhasa-is-jaha-me-aur-koyi-hai-nahi', // Teri Aaradhana
  qSKwCgMNK6U: 'hi-hr-sval-ka-jvab-too', // Tu Hi Tu
  KjsNst71igU: 'hi-teree-stuti-main-kroon-aaradhna-kroon-dil-se-dil-se-2', // Teri Stuti
  Eo7o053vrj8: 'hi-jnm-liyo-jnm-liyo', // Janam Liyo
  DJBLEc7nDBU: 'hi-chinta-n-kr-vo-tere-sath-hai', // Chinta Na Kar
  BZh1tOEpucA: 'hi-aasma-se-koee-dahatee-pe-aaya', // Hindi Christmas
  '3MhXoCOO_Rk': 'hi-teree-stooti-main-krun-aaradhna-krun', // Teri Aaradhana Ho
  'G7GexyQ-EY0': 'hi-shara-mujhko-chahiye-shara-de-mujhe-khuda', // Jab Tera Na Ho Koi Sahara
};

function latinKey(s: string): string {
  const roman = /[\u0900-\u097F]/.test(s) ? romanizeDevanagari(s) : s;
  return roman
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 48);
}

function scoreMatch(videoTitle: string, song: SongRow): number {
  const vtLatin = latinKey(videoTitle.replace(/\([^)]*\)|\[[^\]]*\]|ft\.?.*$/gi, ' '));
  const vtNorm = normalizeForMatch(videoTitle);
  if (vtLatin.length < 4 && vtNorm.length < 6) return 0;

  const candidates = [song.titleNative, ...song.aliases, song.firstLine, slugifyTitle(song.titleNative)].filter(Boolean);
  let best = 0;
  for (const c of candidates) {
    const sNorm = normalizeForMatch(c);
    const sLatin = latinKey(c);
    if (sNorm && vtNorm && (sNorm === vtNorm || (sNorm.length >= 10 && vtNorm.includes(sNorm.slice(0, 20))))) {
      best = Math.max(best, 90);
    }
    if (sLatin.length >= 6 && vtLatin.length >= 6) {
      if (sLatin === vtLatin) best = Math.max(best, 95);
      else if (vtLatin.includes(sLatin.slice(0, Math.min(16, sLatin.length)))) best = Math.max(best, 82);
      else if (sLatin.includes(vtLatin.slice(0, Math.min(16, vtLatin.length)))) best = Math.max(best, 78);
    }
    // Significant roman token hits from video title against romanized song title
    const stop = /^(live|official|music|video|bridge|nations|worship|hindi|christian|ft|feat|song|pastor|new|series|house|media|originals|acoustic|jaago|redsea|films)$/;
    const weak = /^(yeshu|yeshua|jesus|prabhu|khuda|masih|aaradhana|stuti|hallelujah)$/;
    const vtTokens = videoTitle
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4 && !stop.test(t));
    const strongTokens = vtTokens.filter((t) => !weak.test(t));
    const songLatin = latinKey(`${song.titleNative} ${song.firstLine}`);
    let hit = 0;
    for (const t of strongTokens) if (songLatin.includes(t)) hit += 1;
    if (strongTokens.length && hit >= 1) best = Math.max(best, 58 + hit * 14);
  }
  if (song.prefer && best >= 50) best += 8;
  return Math.min(100, best);
}

async function oembedTitle(youtubeId: string): Promise<string | null> {
  const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeId}`)}&format=json`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string };
    return data.title?.trim() || null;
  } catch {
    return null;
  }
}

async function main() {
  const songs = loadSongs();
  const usedSongIds = new Set<string>();
  const matched: Array<{
    youtubeId: string;
    videoTitle: string;
    songId: string;
    score: number;
    songTitle: string;
  }> = [];
  const ambiguous: Array<{ youtubeId: string; videoTitle: string; candidates: Array<{ id: string; score: number }> }> =
    [];
  const unmatched: Array<{ youtubeId: string; videoTitle: string | null; reason: string }> = [];

  const byId = new Map(songs.map((s) => [s.id, s]));

  for (const url of PRIMARY_URLS) {
    const youtubeId = youtubeIdFromUrl(url);
    if (!youtubeId) {
      unmatched.push({ youtubeId: url, videoTitle: null, reason: 'bad-url' });
      continue;
    }
    let videoTitle = await oembedTitle(youtubeId);
    if (!videoTitle && CURATED[youtubeId]) {
      // oEmbed can fail for some IDs; still attach via curated map
      videoTitle = null;
    }

    let song: SongRow | undefined;
    let topScore = 0;

    const curatedId = CURATED[youtubeId];
    if (curatedId && byId.has(curatedId)) {
      song = byId.get(curatedId);
      topScore = 100;
    } else if (videoTitle) {
      const scored = songs
        .map((s) => ({ song: s, score: scoreMatch(videoTitle!, s) }))
        .filter((x) => x.score >= 70)
        .sort((a, b) => b.score - a.score || (b.song.prefer ? 1 : 0) - (a.song.prefer ? 1 : 0));

      const fresh = scored.filter((x) => !usedSongIds.has(x.song.id));
      const pool = fresh.length ? fresh : scored;
      if (pool.length) {
        const top = pool[0]!;
        const second = pool[1];
        if (second && second.score >= top.score - 5 && second.score >= 70) {
          ambiguous.push({
            youtubeId,
            videoTitle,
            candidates: pool.slice(0, 4).map((p) => ({ id: p.song.id, score: p.score })),
          });
        }
        song = top.song;
        topScore = top.score;
      }
    }

    if (!song) {
      unmatched.push({
        youtubeId,
        videoTitle: typeof videoTitle === 'string' ? videoTitle : null,
        reason: videoTitle ? 'no-score' : 'oembed-failed',
      });
      continue;
    }
    const titleForMedia =
      typeof videoTitle === 'string' && videoTitle.length > 2 && !videoTitle.startsWith('hi-')
        ? videoTitle.slice(0, 120)
        : song.titleNative.slice(0, 120);

    const existing = asMediaArray(song.media);
    if (existing.some((m) => m.youtubeId === youtubeId)) {
      matched.push({
        youtubeId,
        videoTitle: titleForMedia,
        songId: song.id,
        score: topScore,
        songTitle: song.titleNative,
      });
      usedSongIds.add(song.id);
      continue;
    }

    const item: MediaItem = {
      youtubeId,
      start: 0,
      kind: 'lyric',
      title: titleForMedia,
      status: 'ok',
      checkedAt: TODAY,
    };
    const nextMedia = [...existing, item];
    song.media = nextMedia;

    if (!dryRun) {
      const raw = JSON.parse(readFileSync(song.path, 'utf8')) as Record<string, unknown>;
      raw.media = nextMedia;
      raw.updated = TODAY;
      writeFileSync(song.path, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
    }

    matched.push({
      youtubeId,
      videoTitle: titleForMedia,
      songId: song.id,
      score: topScore,
      songTitle: song.titleNative,
    });
    usedSongIds.add(song.id);
  }

  const newWithoutVideo = songs
    .filter((s) => s.prefer)
    .filter((s) => asMediaArray(s.media).length === 0)
    .map((s) => ({ id: s.id, title: s.titleNative }));

  const report = {
    dryRun,
    urls: PRIMARY_URLS.length,
    matched: matched.length,
    ambiguous: ambiguous.length,
    unmatched: unmatched.length,
    matches: matched,
    ambiguousDetails: ambiguous,
    unmatchedDetails: unmatched,
    newSongsStillWithoutVideo: newWithoutVideo,
  };
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

void main();
