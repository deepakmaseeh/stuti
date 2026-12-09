import { describe, expect, it } from 'vitest';
import {
  ALL_SLIDE_BGS,
  BUILTIN_SLIDE_THEMES,
  resolveSlideLook,
  SLIDE_BG_HEX,
  SLIDE_FG_HEX,
  slideLookCssVars,
} from '../../src/lib/sets/slide-theme';

describe('slide theme resolve', () => {
  it('provides built-in presets', () => {
    expect(BUILTIN_SLIDE_THEMES.length).toBeGreaterThanOrEqual(4);
    expect(BUILTIN_SLIDE_THEMES.map((t) => t.id)).toContain('leather');
  });

  it('exposes a wider swatch palette with matching hex maps', () => {
    expect(ALL_SLIDE_BGS.length).toBeGreaterThanOrEqual(8);
    for (const bg of ALL_SLIDE_BGS) {
      expect(SLIDE_BG_HEX[bg]).toMatch(/^[0-9A-F]{6}$/i);
      expect(SLIDE_FG_HEX[bg].body).toMatch(/^[0-9A-F]{6}$/i);
    }
  });

  it('resolves set theme with per-slide overrides', () => {
    const look = resolveSlideLook(
      { bg: 'maroon', textScale: 'medium', align: 'center' },
      { bg: 'white', textScale: 'large', align: 'left' },
    );
    expect(look.bg).toBe('white');
    expect(look.textScale).toBe('large');
    expect(look.align).toBe('left');
    expect(look.bgHex).toBe('FFFFFF');
    expect(look.bodyColor).toBe('1A0F0E');
  });

  it('emits CSS variables for preview', () => {
    const vars = slideLookCssVars(resolveSlideLook({ bg: 'black', textScale: 'small' }));
    expect(vars['--slide-bg']).toBe('#000000');
    expect(vars['--slide-scale']).toBe(String(0.85));
  });
});
