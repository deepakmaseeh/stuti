/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { EDITOR_UI_KEY, readEditorUi, writeEditorUi } from '../../src/lib/editor-ui';

describe('editor-ui prefs', () => {
  afterEach(() => localStorage.clear());

  it('persists collapse flags', () => {
    writeEditorUi({ collapseDetails: true, collapseMeta: true });
    const ui = readEditorUi();
    expect(ui.collapseDetails).toBe(true);
    expect(ui.collapseMeta).toBe(true);
    expect(JSON.parse(localStorage.getItem(EDITOR_UI_KEY) || '{}').collapseMeta).toBe(true);
  });

  it('recovers from corrupt JSON', () => {
    localStorage.setItem(EDITOR_UI_KEY, '{not-json');
    expect(readEditorUi().v).toBe(1);
    expect(readEditorUi().collapseDetails).toBe(false);
  });
});
