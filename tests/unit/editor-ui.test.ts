/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { EDITOR_UI_KEY, readEditorUi, writeEditorUi } from '../../src/lib/editor-ui';

describe('editor-ui prefs', () => {
  afterEach(() => localStorage.clear());

  it('clamps toc width and persists', () => {
    writeEditorUi({ tocWidth: 999, collapseToc: true });
    const ui = readEditorUi();
    expect(ui.tocWidth).toBe(320);
    expect(ui.collapseToc).toBe(true);
    expect(JSON.parse(localStorage.getItem(EDITOR_UI_KEY) || '{}').collapseToc).toBe(true);
  });

  it('recovers from corrupt JSON', () => {
    localStorage.setItem(EDITOR_UI_KEY, '{not-json');
    expect(readEditorUi().v).toBe(1);
    expect(readEditorUi().tocWidth).toBe(200);
  });
});
