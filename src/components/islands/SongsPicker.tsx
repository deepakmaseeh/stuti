import { useEffect, useMemo, useState } from 'preact/hooks';
import { Check } from 'lucide-preact';
import { t } from '../../i18n';
import { loadMeta, loadNumbers, type Hit, type MetaRow, type NumbersMap } from '../../lib/search';
import { site } from '../../site.config';
import LetterBrowser from './LetterBrowser';
import Sheet from './Sheet';

export type SongPick = { songId: string; book: string; badge: string; title: string };

function serialList(numbers: NumbersMap, meta: Record<string, MetaRow>): SongPick[] {
  const out: SongPick[] = [];
  for (const book of Object.keys(numbers).sort((a, b) => a.localeCompare(b))) {
    const map = numbers[book] ?? {};
    const nums = Object.keys(map).sort((a, b) => {
      const na = parseInt(a, 10);
      const nb = parseInt(b, 10);
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
      return a.localeCompare(b, undefined, { numeric: true });
    });
    for (const num of nums) {
      const songId = map[num]!;
      const row = meta[songId];
      out.push({
        songId,
        book,
        badge: `${book} ${num}`,
        title: row?.[0] ?? songId,
      });
    }
  }
  return out;
}

type Mode = 'browse' | 'list';

export default function SongsPicker({
  open,
  onClose,
  onPick,
  excludeIds = [],
  /** Sets allow the same song more than once; My lists usually do not. */
  allowMulti = true,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (song: SongPick) => boolean | void;
  excludeIds?: string[];
  allowMulti?: boolean;
}) {
  const [meta, setMeta] = useState<Record<string, MetaRow> | null>(null);
  const [numbers, setNumbers] = useState<NumbersMap>({});
  const [q, setQ] = useState('');
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>('browse');
  const [addedCounts, setAddedCounts] = useState<Record<string, number>>({});
  const [flashId, setFlashId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFailed(false);
    setMode('browse');
    setQ('');
    setFlashId(null);
    // Snapshot membership only when the sheet opens so ✓ / ×N survive mid-session adds.
    const initial: Record<string, number> = {};
    for (const id of excludeIds) initial[id] = 1;
    setAddedCounts(initial);
    Promise.all([loadMeta(), loadNumbers()])
      .then(([m, n]) => {
        setMeta(m);
        setNumbers(n);
      })
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- init from excludeIds only on open
  }, [open]);

  useEffect(() => {
    if (!flashId) return;
    const tmr = window.setTimeout(() => setFlashId(null), 800);
    return () => window.clearTimeout(tmr);
  }, [flashId]);

  const all = useMemo(() => {
    if (!meta) return [];
    return serialList(numbers, meta);
  }, [meta, numbers]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((s) => {
      if (!needle) return true;
      return (
        s.badge.toLowerCase().includes(needle) ||
        s.title.toLowerCase().includes(needle) ||
        s.songId.toLowerCase().includes(needle)
      );
    });
  }, [all, q]);

  const markAdded = (songId: string) => {
    setAddedCounts((prev) => ({ ...prev, [songId]: (prev[songId] ?? 0) + 1 }));
    setFlashId(songId);
  };

  const handlePick = (song: SongPick) => {
    const count = addedCounts[song.songId] ?? 0;
    if (!allowMulti && count > 0) return;
    const ok = onPick(song);
    if (ok === false) return;
    markAdded(song.songId);
  };

  const pickHit = (hit: Hit) => {
    const [b = site.defaultBookId] = hit.badge.split(' ');
    handlePick({ songId: hit.id, book: b, badge: hit.badge, title: hit.title });
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('set.songsList')} id="songs-pick">
      <div class="songs-picker">
        <div class="segmented segmented--2" role="tablist" aria-label={t('set.songsList')}>
          <button
            type="button"
            role="tab"
            class="segmented__btn"
            aria-selected={mode === 'browse'}
            onClick={() => setMode('browse')}
          >
            {t('desktop.browse')}
          </button>
          <button
            type="button"
            role="tab"
            class="segmented__btn"
            aria-selected={mode === 'list'}
            onClick={() => setMode('list')}
          >
            {t('sets.list')}
          </button>
        </div>

        {mode === 'list' ? (
          <>
            <label class="field">
              <span class="visually-hidden">{t('set.filterSongs')}</span>
              <input
                class="field__input"
                type="search"
                placeholder={t('set.filterSongs')}
                value={q}
                onInput={(e) => setQ(e.currentTarget.value)}
              />
            </label>
            {failed ? <p class="notice">{t('desktop.previewError')}</p> : null}
            {!meta && !failed ? <p class="muted">{t('desktop.loading')}</p> : null}
            <ol class="songs-picker__list">
              {filtered.map((s) => {
                const count = addedCounts[s.songId] ?? 0;
                const added = count > 0;
                return (
                  <li key={s.songId}>
                    <button
                      type="button"
                      class={[
                        'songs-picker__row',
                        added ? 'is-added' : '',
                        flashId === s.songId ? 'is-flash' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => handlePick(s)}
                      aria-label={
                        added
                          ? count > 1
                            ? `Added ${count} times: ${s.title}`
                            : `Added: ${s.title}`
                          : `Add ${s.title}`
                      }
                    >
                      <span class="songs-picker__badge">{s.badge}</span>
                      <span class="songs-picker__title">{s.title}</span>
                      <span
                        class={['songs-picker__add', added ? 'is-check' : ''].filter(Boolean).join(' ')}
                        aria-hidden="true"
                      >
                        {added ? (
                          count > 1 ? (
                            <>
                              <Check size={16} strokeWidth={2.5} />
                              <span class="songs-picker__count">×{count}</span>
                            </>
                          ) : (
                            <Check size={18} strokeWidth={2.5} />
                          )
                        ) : (
                          '+'
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {meta && filtered.length === 0 ? <p class="muted">{t('set.noSongsMatch')}</p> : null}
          </>
        ) : (
          <LetterBrowser
            onSelect={pickHit}
            pickMode
            addedCounts={addedCounts}
            flashId={flashId}
            allowMulti={allowMulti}
          />
        )}
      </div>
    </Sheet>
  );
}
