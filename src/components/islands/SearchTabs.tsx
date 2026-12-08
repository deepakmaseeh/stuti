import { useEffect } from 'preact/hooks';
import { loadNumbers, lookupNumber } from '../../lib/search';
import { songUrl } from '../../lib/songs';
import LetterBrowser from './LetterBrowser';
import type { BookChip } from '../../lib/book-chip';

/** Search = language → letter → songs only (MASTER §6). No text box / number keypad / extra tabs. */
export default function SearchTabs({ books }: { books: BookChip[] }) {
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const book = p.get('book');
    const n = p.get('n');
    if (book && n) {
      loadNumbers()
        .then((map) => {
          const id = lookupNumber(map, book, n);
          if (id) location.replace(`${songUrl(id)}?from=${book.toLowerCase()}`);
        })
        .catch(() => {});
    } else if (p.has('q') || p.has('tab')) {
      history.replaceState(null, '', `/search/${location.hash}`);
    }
  }, []);

  return (
    <div class="search search--unified" data-feature="search">
      <LetterBrowser books={books} />
    </div>
  );
}
