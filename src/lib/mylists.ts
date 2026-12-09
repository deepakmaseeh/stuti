/**
 * My Lists — Persistent church song lists and custom user songbooks.
 * Dual-writes to localStorage (`stuti:mylists:v1`) and IndexedDB workspace.
 * Supports WhatsApp text formatting and URL encoding for instant sharing.
 */

import { ensureWorkspace, persistMyLists } from './db';

export type CustomSongList = {
  id: string;
  title: string;
  description?: string;
  songIds: string[];
  createdAt: number;
  updatedAt: number;
};

export const MY_LISTS_KEY = 'stuti:mylists:v1';

export function getMyLists(): CustomSongList[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    void ensureWorkspace();
    const raw = localStorage.getItem(MY_LISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMyLists(lists: CustomSongList[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MY_LISTS_KEY, JSON.stringify(lists));
    persistMyLists(lists);
    window.dispatchEvent(new CustomEvent('stuti:mylists:changed', { detail: lists }));
  } catch {}
}

export function createCustomList(title: string, description?: string, songIds: string[] = []): CustomSongList {
  const lists = getMyLists();
  const newList: CustomSongList = {
    id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: title.trim() || 'My Church Songs',
    description: description?.trim() || '',
    songIds: [...new Set(songIds)],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  lists.unshift(newList);
  saveMyLists(lists);
  return newList;
}

export function updateCustomList(id: string, patch: Partial<Omit<CustomSongList, 'id' | 'createdAt'>>): CustomSongList | null {
  const lists = getMyLists();
  const idx = lists.findIndex((l) => l.id === id);
  if (idx === -1) return null;
  const updated: CustomSongList = {
    ...lists[idx]!,
    ...patch,
    updatedAt: Date.now(),
  };
  lists[idx] = updated;
  saveMyLists(lists);
  return updated;
}

export function deleteCustomList(id: string): CustomSongList | null {
  const lists = getMyLists();
  const idx = lists.findIndex((l) => l.id === id);
  if (idx === -1) return null;
  const [removed] = lists.splice(idx, 1);
  saveMyLists(lists);
  return removed ?? null;
}

export function addSongToCustomList(listId: string, songId: string): boolean {
  const lists = getMyLists();
  const target = lists.find((l) => l.id === listId);
  if (!target) return false;
  if (!target.songIds.includes(songId)) {
    target.songIds.push(songId);
    target.updatedAt = Date.now();
    saveMyLists(lists);
    return true;
  }
  return false;
}

export function removeSongFromCustomList(listId: string, songId: string): boolean {
  const lists = getMyLists();
  const target = lists.find((l) => l.id === listId);
  if (!target) return false;
  const idx = target.songIds.indexOf(songId);
  if (idx !== -1) {
    target.songIds.splice(idx, 1);
    target.updatedAt = Date.now();
    saveMyLists(lists);
    return true;
  }
  return false;
}

/** Encode a list into a compact URL-safe base64 string for sharing. */
export function encodeListShare(list: Pick<CustomSongList, 'title' | 'description' | 'songIds'>): string {
  const payload = {
    t: list.title,
    d: list.description || '',
    s: list.songIds,
  };
  try {
    const json = JSON.stringify(payload);
    // encode UTF-8 bytes to base64
    const utf8Bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < utf8Bytes.length; i++) {
      binary += String.fromCharCode(utf8Bytes[i]!);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

/** Decode a list from URL-safe base64 share string. */
export function decodeListShare(encoded: string): { title: string; description: string; songIds: string[] } | null {
  try {
    let base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) base64 += '=';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (parsed && typeof parsed.t === 'string' && Array.isArray(parsed.s)) {
      return {
        title: parsed.t,
        description: typeof parsed.d === 'string' ? parsed.d : '',
        songIds: parsed.s.filter((x: any) => typeof x === 'string'),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/** Meta row: [title, roman, lang, badge, firstLine, tags] */
type ListMeta = Record<string, [string, string, string, string, string, string[]] | undefined>;

function songLabel(meta: ListMeta | Record<string, unknown>, id: string): { name: string; badge: string } {
  const m = meta[id] as unknown;
  if (Array.isArray(m)) {
    return { name: (m[0] as string) || id, badge: (m[3] as string) || '' };
  }
  if (m && typeof m === 'object') {
    const row = m as {
      titleNative?: string;
      titleEn?: string;
      bookNumber?: string;
      bookId?: string;
    };
    const name = row.titleNative || row.titleEn || id;
    const badge =
      row.bookNumber != null
        ? `${row.bookId ? `${row.bookId} ` : ''}#${row.bookNumber}`.trim()
        : '';
    return { name, badge };
  }
  return { name: id, badge: '' };
}

export function listImportUrl(list: CustomSongList, siteUrl = 'https://stutisong.in'): string {
  const code = encodeListShare(list);
  return `${siteUrl}/lists/?import_list=${encodeURIComponent(code)}`;
}

/** Plain numbered song list (for copy / print header). */
export function formatListPlainText(list: CustomSongList, meta: ListMeta = {}): string {
  const lines: string[] = [list.title];
  if (list.description) lines.push(list.description, '');
  lines.push(`Songs (${list.songIds.length}):`);
  list.songIds.forEach((id, idx) => {
    const { name, badge } = songLabel(meta, id);
    lines.push(`${idx + 1}. ${badge ? `${badge} · ` : ''}${name}`);
  });
  return lines.join('\n');
}

/** Build WhatsApp text for a custom song list */
export function formatListWhatsAppText(
  list: CustomSongList,
  meta: ListMeta = {},
  siteUrl = 'https://stutisong.in',
): string {
  const lines: string[] = [
    `*${list.title}*`,
    list.description ? `${list.description}\n` : '',
    `*Songs (${list.songIds.length}):*`,
  ].filter(Boolean);

  list.songIds.forEach((id, idx) => {
    const { name, badge } = songLabel(meta, id);
    lines.push(`${idx + 1}. ${badge ? `[${badge}] ` : ''}${name}\n   ${siteUrl}/song/${id}/`);
  });

  lines.push(`\n*Open & Save this list on Stuti Songs:*\n${listImportUrl(list, siteUrl)}`);
  return lines.join('\n');
}

function openHtmlPrint(html: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (!w) {
    URL.revokeObjectURL(url);
    throw new Error('popup blocked');
  }
  // Revoke after the print tab has loaded the blob.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Open a print window with the numbered song list (titles only). */
export function printCustomList(list: CustomSongList, meta: ListMeta = {}): void {
  const rows = list.songIds
    .map((id, idx) => {
      const { name, badge } = songLabel(meta, id);
      const safeName = name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeBadge = badge.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<tr><td style="padding:6px 10px;border-bottom:1px solid #ddd;width:2.5rem">${idx + 1}</td><td style="padding:6px 10px;border-bottom:1px solid #ddd;color:#8b1e2d;font-weight:700;white-space:nowrap">${safeBadge}</td><td style="padding:6px 10px;border-bottom:1px solid #ddd">${safeName}</td></tr>`;
    })
    .join('');
  const title = list.title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const desc = (list.description || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
<style>body{font:16px/1.45 system-ui,sans-serif;padding:24px;color:#1a0f0e}h1{font-size:22px;margin:0 0 4px}p{color:#666;margin:0 0 16px}table{width:100%;border-collapse:collapse}</style></head>
<body><h1>${title}</h1>${desc ? `<p>${desc}</p>` : ''}<table>${rows}</table>
<script>window.addEventListener('load',function(){setTimeout(function(){window.print()},250)});<\/script></body></html>`;
  openHtmlPrint(html);
}

type BundleSong = {
  t: string[];
  sec: Array<{ label: string; lines: Array<[string?, string?, string?]> }>;
};

/** Fetch lyrics and open a print dialog (Save as PDF from the browser print dialog). */
export async function printCustomListLyrics(
  list: CustomSongList,
  meta: ListMeta = {},
): Promise<void> {
  const books = new Set<string>();
  for (const id of list.songIds) {
    const badge = meta[id]?.[3] ?? '';
    const book = badge.split(/\s+/)[0];
    if (book) books.add(book);
  }
  const bundles = await Promise.all(
    [...books].map((b) =>
      fetch(`/data/books/${b}.json`)
        .then((r) => (r.ok ? (r.json() as Promise<{ songs: Record<string, BundleSong> }>) : null))
        .catch(() => null),
    ),
  );
  const byId = new Map<string, BundleSong>();
  for (const bundle of bundles) {
    if (!bundle?.songs) continue;
    for (const [id, song] of Object.entries(bundle.songs)) byId.set(id, song);
  }

  const articles: string[] = [];
  for (const id of list.songIds) {
    const song = byId.get(id);
    const { name, badge } = songLabel(meta, id);
    if (!song) {
      articles.push(
        `<article style="page-break-after:always"><h1>${name}</h1><p style="color:#888">${badge || id} — lyrics unavailable offline</p></article>`,
      );
      continue;
    }
    const sections = song.sec
      .map((sec) => {
        const lines = sec.lines
          .map((ln) => {
            const parts = [ln[0], ln[1], ln[2]].filter(Boolean);
            return `<p style="margin:0 0 6px">${parts.map((p) => `<span style="display:block">${p}</span>`).join('')}</p>`;
          })
          .join('');
        return `<h2 style="font-size:14px;letter-spacing:.08em;text-transform:uppercase;color:#8b1e2d;margin:18px 0 8px">${sec.label}</h2>${lines}`;
      })
      .join('');
    articles.push(
      `<article style="page-break-after:always"><p style="color:#8b1e2d;font-weight:700;margin:0 0 4px">${badge}</p><h1 style="margin:0 0 12px">${song.t[0] || name}</h1>${sections}</article>`,
    );
  }

  const title = list.title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title} — lyrics</title>
<style>body{font:17px/1.55 system-ui,sans-serif;padding:20px;color:#1a0f0e;max-width:40rem;margin:0 auto}@media print{body{padding:0}}</style></head>
<body><header style="margin-bottom:20px;border-bottom:2px solid #8b1e2d;padding-bottom:10px"><h1 style="margin:0;font-size:22px">${title}</h1><p style="margin:4px 0 0;color:#666">${list.songIds.length} songs</p></header>${articles.join('')}
<script>window.addEventListener('load',function(){setTimeout(function(){window.print()},250)});<\/script></body></html>`;
  openHtmlPrint(html);
}
