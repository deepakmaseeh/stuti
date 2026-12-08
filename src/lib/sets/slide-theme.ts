import type { SlideBg, SlideTextScale } from './schema';

/** Hex backgrounds for PPT (and Present CSS tokens via class). */
export const SLIDE_BG_HEX: Record<SlideBg, string> = {
  leather: '3D2418',
  black: '000000',
  white: 'FFFFFF',
  maroon: '2E1418',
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

/** Present CSS modifier: leather maps to default present--leather. */
export function presentThemeClass(bg: SlideBg | undefined): 'leather' | 'black' | 'white' {
  if (bg === 'black' || bg === 'white') return bg;
  return 'leather';
}
