import { describe, expect, it } from 'vitest';
import { BUILTIN_SLIDE_THEMES, resolveSlideLook, slideLookCssVars } from '../../src/lib/sets/slide-theme';

describe('slide theme resolve', () => {
  it('provides built-in presets', () => {
    expect(BUILTIN_SLIDE_THEMES.length).toBeGreaterThanOrEqual(4);
    expect(BUILTIN_SLIDE_THEMES.map((t) => t.id)).toContain('leather');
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
