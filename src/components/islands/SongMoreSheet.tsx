import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { FileDown, FileText, Share2, Sun, X } from 'lucide-preact';
import { t } from '../../i18n';
import { shareLink } from '../../lib/share';
import { updatePrefs } from '../../lib/storage';
import { showToast } from '../../lib/toast';
import { isAwake, onWakeChange, setKeepAwake, wakeLockSupported } from '../../lib/wakelock';

export type SongMoreProps = {
  id: string;
  book: string;
  number: string;
  share: { title: string; text: string; url: string };
};

export default function SongMoreSheet({ info }: { info: SongMoreProps }) {
  const [open, setOpen] = useState(false);
  const [awake, setAwake] = useState(false);
  const [wakeSupported, setWakeSupported] = useState(true);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (target?.closest?.('[data-open-song-more]')) {
        e.preventDefault();
        setOpen(true);
      }
    };
    const onOpenMore = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    setWakeSupported(wakeLockSupported());
    setAwake(isAwake());
    const offWake = onWakeChange(setAwake);
    document.addEventListener('click', onDocClick);
    addEventListener('stuti:open-song-more', onOpenMore);
    document.addEventListener('keydown', onKey);
    return () => {
      offWake();
      document.removeEventListener('click', onDocClick);
      removeEventListener('stuti:open-song-more', onOpenMore);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleAwake = async () => {
    if (!wakeSupported) {
      showToast(t('song.wakeUnsupported'));
      return;
    }
    try {
      await setKeepAwake(!awake);
      updatePrefs({ keepAwake: !awake });
    } catch {
      showToast(t('song.wakeUnsupported'));
    }
  };

  if (!open) return null;

  const content = (
    <>
      <div class="v3-scrim" onClick={() => setOpen(false)} />
      <div class="v3-sheet v3-drawer" role="dialog" aria-modal="true" aria-label="Song options">
        <div class="grab" />
        <div class="sh">
          <h2>
            {info.book} {info.number}
          </h2>
          <button type="button" class="ib ink" aria-label="Close" onClick={() => setOpen(false)}>
            <X size={22} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <div class="sb">
          <button
            type="button"
            class="row-v3"
            data-feature="keep-awake"
            aria-pressed={awake ? 'true' : 'false'}
            onClick={() => void toggleAwake()}
          >
            <Sun size={20} strokeWidth={1.75} aria-hidden="true" />
            <span class="t">{awake ? t('song.screenOn') : t('song.keepAwake')}</span>
          </button>
          <button
            type="button"
            class="row-v3"
            data-feature="share"
            onClick={() => {
              setOpen(false);
              void shareLink(info.share);
            }}
          >
            <Share2 size={20} strokeWidth={1.75} aria-hidden="true" />
            <span class="t">Share song</span>
          </button>
          <a
            class="row-v3"
            href={`/print/lyrics/?song=${encodeURIComponent(info.id)}`}
            data-feature="pdf"
            onClick={() => setOpen(false)}
          >
            <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
            <span class="t">Lyrics PDF</span>
          </a>
          <a
            class="row-v3"
            href={`/slides/?song=${encodeURIComponent(info.id)}`}
            data-feature="ppt"
            onClick={() => setOpen(false)}
          >
            <FileDown size={20} strokeWidth={1.75} aria-hidden="true" />
            <span class="t">PowerPoint slides</span>
          </a>
        </div>
      </div>
    </>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
