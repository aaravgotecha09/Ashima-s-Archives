import type { Book, Highlight } from './types';

export interface QuoteView {
  highlight: Highlight;
  bookTitle: string;
  author: string;
}

/** Quote Vault: every highlight across all books, newest first, filtered by text, note, title or author. */
export function filterQuotes(highlights: Highlight[], books: Book[], query: string): QuoteView[] {
  const byId = new Map(books.map(b => [b.id, b]));
  const q = query.trim().toLowerCase();
  return highlights
    .map(h => ({ highlight: h, bookTitle: byId.get(h.bookId)?.title ?? 'Unknown book', author: byId.get(h.bookId)?.author ?? '' }))
    .filter(v => !q || [v.highlight.text, v.highlight.note ?? '', v.bookTitle, v.author].some(x => x.toLowerCase().includes(q)))
    .sort((a, b) => b.highlight.createdAt - a.highlight.createdAt);
}
