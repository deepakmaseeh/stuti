import { Check } from 'lucide-preact';
import { LANG_TAG } from '../../lib/scripts';
import type { Lang } from '../../lib/schema';
import type { Hit } from '../../lib/search';
import { songUrl } from '../../lib/songs';

/** Preact twin of SongRow.astro + NumberBadge.astro for client-rendered lists. */
export default function SongHitRow({
  hit,
  href,
  onSelect,
  pickMode = false,
  addedCount = 0,
  flash = false,
  allowMulti = true,
}: {
  hit: Hit;
  href?: string;
  /** When set, row is a button that picks the song instead of navigating. */
  onSelect?: (hit: Hit) => void;
  pickMode?: boolean;
  addedCount?: number;
  flash?: boolean;
  allowMulti?: boolean;
}) {
  const [book = '', number = ''] = hit.badge.split(' ');
  const lang = hit.lang as Lang;
  const added = addedCount > 0;
  const locked = added && !allowMulti;

  const body = (
    <>
      <span class="badge badge--list" role="img" aria-label={hit.badge}>
        <span class="badge__book" aria-hidden="true">
          {book}
        </span>
        <span class="badge__num" aria-hidden="true">
          {number}
        </span>
      </span>
      <span class="song-row__text">
        <span class="song-row__title" lang={LANG_TAG.n[lang]}>
          {hit.title}
        </span>
        {hit.roman && hit.roman !== hit.title && (
          <span class="song-row__sub" lang={LANG_TAG.r[lang]}>
            {hit.roman}
          </span>
        )}
      </span>
      {pickMode || onSelect ? (
        <span
          class={['songs-picker__add', added ? 'is-check' : ''].filter(Boolean).join(' ')}
          aria-hidden="true"
        >
          {added ? (
            addedCount > 1 ? (
              <>
                <Check size={16} strokeWidth={2.5} />
                <span class="songs-picker__count">×{addedCount}</span>
              </>
            ) : (
              <Check size={18} strokeWidth={2.5} />
            )
          ) : (
            '+'
          )}
        </span>
      ) : null}
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        class={[
          'song-row',
          'song-row--btn',
          'songs-picker__row',
          added ? 'is-added' : '',
          flash ? 'is-flash' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={() => {
          if (locked) return;
          onSelect(hit);
        }}
        aria-label={
          added
            ? addedCount > 1
              ? `Added ${addedCount} times: ${hit.title}`
              : `Added: ${hit.title}`
            : `Add ${hit.title}`
        }
      >
        {body}
      </button>
    );
  }

  return (
    <a class="song-row" href={href ?? songUrl(hit.id)} data-astro-reload>
      {body}
    </a>
  );
}
