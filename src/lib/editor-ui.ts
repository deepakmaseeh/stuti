/**
 * Lightweight Worship Set editor / shell chrome preferences (LocalStorage only).
 * Keep payload small — no large layout objects.
 */
export const EDITOR_UI_KEY = 'stuti:editorUi';

export type EditorUiPrefs = {
  v: 1;
  /** Collapse song finder / picker preference (desktop). */
  collapseFinder?: boolean;
  /** Collapse Slide Studio block. */
  collapseDetails?: boolean;
  /** Collapse set meta (date/time/service) into a compact row. */
  collapseMeta?: boolean;
};

const DEFAULTS: EditorUiPrefs = {
  v: 1,
  collapseFinder: false,
  collapseDetails: false,
  collapseMeta: false,
};

export function readEditorUi(): EditorUiPrefs {
  if (typeof localStorage === 'undefined') return { ...DEFAULTS };
  try {
    const raw = JSON.parse(localStorage.getItem(EDITOR_UI_KEY) || '{}') as Partial<EditorUiPrefs>;
    return {
      ...DEFAULTS,
      ...raw,
      v: 1,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeEditorUi(patch: Partial<EditorUiPrefs>): EditorUiPrefs {
  const next: EditorUiPrefs = {
    ...readEditorUi(),
    ...patch,
    v: 1,
  };
  try {
    localStorage.setItem(EDITOR_UI_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}
