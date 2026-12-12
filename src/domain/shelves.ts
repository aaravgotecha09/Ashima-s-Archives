import type { Book, Shelf, ShelfBook } from './types';

export interface ShelfView {
  id: string;
  title: string;
  custom: boolean;
  books: Book[];
}

export function matchesQuery(b: Book, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [b.title, b.author, ...b.genres, ...b.tags, ...b.moods].some(x => x.toLowerCase().includes(s));
}

/**
 * Builds the visible shelves: Currently Reading, Favourites, Hard-Copy Books, To Be Read, one per primary genre,
 * Paused, Finished, then the user's custom shelves (always shown, even when empty).
 * While searching, empty built-in shelves are hidden.
 */
export function buildShelves(
  books: Book[], customShelves: Shelf[], shelfBooks: ShelfBook[], query = '',
): ShelfView[] {
  const visible = books.filter(b => matchesQuery(b, query));
  const out: ShelfView[] = [];
  const push = (id: string, title: string, list: Book[]): void => {
    if (list.length) out.push({ id, title, custom: false, books: list });
  };

  push('reading', 'Currently Reading', visible.filter(b => b.status === 'reading'));
  push('favourites', 'Favourites', visible.filter(b => b.favourite));
  push('hardcopy', 'Hard-Copy Books', visible.filter(b => b.format === 'physical'));
  push('tbr', 'To Be Read', visible.filter(b => b.status === 'tbr'));

  const genres = new Map<string, Book[]>();
  for (const b of visible) {
    const g = b.genres[0];
    if (!g) continue;
    genres.set(g, [...(genres.get(g) ?? []), b]);
  }
  [...genres.keys()].sort().forEach(g => push(`genre:${g}`, g, genres.get(g) ?? []));

  push('paused', 'Paused', visible.filter(b => b.status === 'paused'));
  push('finished', 'Finished', visible.filter(b => b.status === 'finished'));

  const byId = new Map(books.map(b => [b.id, b]));
  for (const s of customShelves) {
    const list = shelfBooks
      .filter(sb => sb.shelfId === s.id)
      .sort((a, b) => a.sortPosition - b.sortPosition)
      .map(sb => byId.get(sb.bookId))
      .filter((b): b is Book => !!b && matchesQuery(b, query));
    if (!query.trim() || list.length) out.push({ id: s.id, title: s.name, custom: true, books: list });
  }
  return out;
}
