import type { SlideAlign, SlideBg, SlideRow, SlideTextScale, SlideTheme } from './schema';

/** Hex backgrounds for PPT (and Present CSS tokens via class). */
export const SLIDE_BG_HEX: Record<SlideBg, string> = {
  leather: '3D2418',
  black: '000000',
  white: 'FFFFFF',
  maroon: '2E1418',
};

/** Foreground text colours that keep readable contrast on each background. */
export const SLIDE_FG_HEX: Record<SlideBg, { title: string; body: string; muted: string }> = {
  leather: { title: 'E9C46A', body: 'F7F2EA', muted: 'C9B8A0' },
  black: { title: 'F5F5F5', body: 'FFFFFF', muted: 'B0B0B0' },
  white: { title: '2E1418', body: '1A0F0E', muted: '666666' },
  maroon: { title: 'E9C46A', body: 'F7F2EA', muted: 'C9B8A0' },
};

export const SLIDE_TEXT_SCALE: Record<SlideTextScale, number> = {
  small: 0.85,
  medium: 1,
  large: 1.2,
};

export const SLIDE_BG_LABEL: Record<SlideBg, string> = {
  leather: 'Leather',
  black: 'Black',
  white: 'White',
  maroon: 'Maroon',
};

export const SLIDE_SCALE_LABEL: Record<SlideTextScale, string> = {
  small: 'S',
  medium: 'M',
  large: 'L',
};

export type BuiltinSlideThemeId = 'leather' | 'midnight' | 'parchment' | 'sanctuary';

export type BuiltinSlideTheme = {
  id: BuiltinSlideThemeId;
  name: string;
  theme: SlideTheme;
};

/** Small built-in collection — stored locally when customized (Phase 3). */
export const BUILTIN_SLIDE_THEMES: BuiltinSlideTheme[] = [
  { id: 'leather', name: 'Leather', theme: { bg: 'leather', textScale: 'medium', align: 'center', lineHeight: 1.35 } },
  { id: 'midnight', name: 'Midnight', theme: { bg: 'black', textScale: 'medium', align: 'center', lineHeight: 1.35 } },
  { id: 'parchment', name: 'Parchment', theme: { bg: 'white', textScale: 'medium', align: 'center', lineHeight: 1.4 } },
  { id: 'sanctuary', name: 'Sanctuary', theme: { bg: 'maroon', textScale: 'large', align: 'center', lineHeight: 1.3 } },
];

/** Present CSS modifier: leather maps to default present--leather. */
export function presentThemeClass(bg: SlideBg | undefined): 'leather' | 'black' | 'white' {
  if (bg === 'black' || bg === 'white') return bg;
  return 'leather';
}

export type ResolvedSlideLook = {
  bg: SlideBg;
  textScale: SlideTextScale;
  align: SlideAlign;
  lineHeight: number;
  titleColor: string;
  bodyColor: string;
  mutedColor: string;
  bgHex: string;
  scaleMul: number;
};

/** Resolve set theme + optional per-slide overrides into one look (Present / PPT / editor preview). */
export function resolveSlideLook(
  setTheme: SlideTheme | undefined,
  slide?: Pick<SlideRow, 'bg' | 'textScale' | 'align'> | null,
): ResolvedSlideLook {
  const bg = slide?.bg ?? setTheme?.bg ?? 'leather';
  const textScale = slide?.textScale ?? setTheme?.textScale ?? 'medium';
  const align = slide?.align ?? setTheme?.align ?? 'center';
  const lineHeight = setTheme?.lineHeight ?? 1.35;
  const fg = SLIDE_FG_HEX[bg];
  return {
    bg,
    textScale,
    align,
    lineHeight,
    titleColor: fg.title,
    bodyColor: fg.body,
    mutedColor: fg.muted,
    bgHex: SLIDE_BG_HEX[bg],
    scaleMul: SLIDE_TEXT_SCALE[textScale],
  };
}

/** CSS variables for live Present / editor preview (no uploads). */
export function slideLookCssVars(look: ResolvedSlideLook): Record<string, string> {
  return {
    '--slide-bg': `#${look.bgHex}`,
    '--slide-title': `#${look.titleColor}`,
    '--slide-body': `#${look.bodyColor}`,
    '--slide-muted': `#${look.mutedColor}`,
    '--slide-align': look.align,
    '--slide-lh': String(look.lineHeight),
    '--slide-scale': String(look.scaleMul),
  };
}
