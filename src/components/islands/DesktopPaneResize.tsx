import { useEffect } from 'preact/hooks';
import { site } from '../../site.config';

const FINDER_KEY = 'stuti:pane:finder';
const SET_KEY = 'stuti:pane:set';
const FINDER_MIN = 240;
const FINDER_MAX = 520;
const SET_MIN = 260;
const SET_MAX = 560;

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function readStored(key: string, fallback: number) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

function applyWidths(finder: number, setW: number) {
  const root = document.documentElement;
  root.style.setProperty('--desktop-finder-w', `${Math.round(finder)}px`);
  root.style.setProperty('--desktop-set-w', `${Math.round(setW)}px`);
}

function ensureHandle(parent: Element, side: 'finder' | 'set') {
  let btn = parent.querySelector(`.pane-resizer--${side}`) as HTMLButtonElement | null;
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pane-resizer pane-resizer--${side}`;
    btn.setAttribute(
      'aria-label',
      side === 'finder' ? 'Resize song browser panel' : 'Resize set panel',
    );
    parent.appendChild(btn);
  }
  return btn;
}

/** Drag the gold edge between panes to stretch left (search) and right (set) columns. */
export default function DesktopPaneResize() {
  useEffect(() => {
    const finderStart = clamp(readStored(FINDER_KEY, site.layout.finderWidth), FINDER_MIN, FINDER_MAX);
    const setStart = clamp(readStored(SET_KEY, site.layout.setWidth), SET_MIN, SET_MAX);
    applyWidths(finderStart, setStart);

    let left: HTMLButtonElement | null = null;
    let right: HTMLButtonElement | null = null;
    let dragging: 'finder' | 'set' | null = null;
    let startX = 0;
    let startW = 0;
    let tries = 0;
    let timer = 0;

    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (dragging === 'finder') {
        const next = clamp(startW + dx, FINDER_MIN, FINDER_MAX);
        applyWidths(next, readStored(SET_KEY, setStart));
        try {
          localStorage.setItem(FINDER_KEY, String(Math.round(next)));
        } catch {
          /* */
        }
      } else {
        const next = clamp(startW - dx, SET_MIN, SET_MAX);
        applyWidths(readStored(FINDER_KEY, finderStart), next);
        try {
          localStorage.setItem(SET_KEY, String(Math.round(next)));
        } catch {
          /* */
        }
      }
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = null;
      document.body.classList.remove('is-resizing-panes');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    const start = (side: 'finder' | 'set', e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragging = side;
      startX = e.clientX;
      const cs = getComputedStyle(document.documentElement);
      startW =
        side === 'finder'
          ? parseFloat(cs.getPropertyValue('--desktop-finder-w')) || finderStart
          : parseFloat(cs.getPropertyValue('--desktop-set-w')) || setStart;
      document.body.classList.add('is-resizing-panes');
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    const onLeft = (e: PointerEvent) => start('finder', e);
    const onRight = (e: PointerEvent) => start('set', e);

    const mount = () => {
      const wide = document.documentElement.dataset.desktop === 'wide';
      const finderEl = document.querySelector('.desktop-finder');
      const setEl = document.querySelector('.desktop-set');
      if (!wide || !finderEl) {
        tries += 1;
        if (tries < 20) timer = window.setTimeout(mount, 100);
        return;
      }

      left = ensureHandle(finderEl, 'finder');
      right = setEl ? ensureHandle(setEl, 'set') : null;
      left.addEventListener('pointerdown', onLeft);
      right?.addEventListener('pointerdown', onRight);
    };

    mount();

    return () => {
      window.clearTimeout(timer);
      left?.removeEventListener('pointerdown', onLeft);
      right?.removeEventListener('pointerdown', onRight);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.classList.remove('is-resizing-panes');
    };
  }, []);

  return null;
}
