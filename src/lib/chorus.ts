import type { Section } from './schema';

/** True when the song has a chorus or refrain section to repeat. */
export function hasChorusSection(sections: Section[]): boolean {
  return sections.some((s) => s.type === 'chorus' || s.type === 'refrain');
}

/** Show "↻ Chorus" after a verse only when the next section is not already the chorus. */
export function shouldShowChorusMarker(
  sections: Section[],
  index: number,
  chorusAfterEachVerse: boolean,
): boolean {
  if (!chorusAfterEachVerse) return false;
  const section = sections[index];
  if (!section || section.type !== 'verse') return false;
  if (!hasChorusSection(sections)) return false;
  const next = sections[index + 1];
  if (next && (next.type === 'chorus' || next.type === 'refrain')) return false;
  return true;
}
