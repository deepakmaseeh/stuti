import type { Lang } from './schema';

/** Book option for Search / Finder chips (letter-browse shell). */
export type BookChip = {
  id: string;
  native: string;
  en: string;
  lang: Lang;
  numbering: 'numeric' | 'alnum';
};
