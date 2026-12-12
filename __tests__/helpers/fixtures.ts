import type { Book, TasteProfile } from '../../src/domain/types';
import { DEFAULT_PROFILE } from '../../src/domain/types';

let n = 0;
export function mkBook(p: Partial<Book> = {}): Book {
  n += 1;
  return {
    id: p.id ?? `b${n}`, title: p.title ?? `Book ${n}`, author: p.author ?? '', description: '',
    format: 'epub', filePath: '/x', coverPath: null, genres: [], tags: [], moods: [], pages: null,
    status: 'tbr', rating: null, favourite: false, createdAt: 1000 + n, lastReadAt: null, finishedAt: null, cover: null, ownership: 'owned', isbn: null, publisher: '', pubYear: null, currentPage: null, notes: '', ...p,
  };
}
export const profile = (p: Partial<TasteProfile> = {}): TasteProfile => ({ ...DEFAULT_PROFILE, ...p });
