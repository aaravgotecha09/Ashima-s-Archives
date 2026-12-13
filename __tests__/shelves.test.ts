import { buildShelves } from '../src/domain/shelves';
import { detectFormat, titleFromFileName } from '../src/import/names';
import { mkBook } from './helpers/fixtures';

test('built-in shelves group by status, favourite and primary genre', () => {
  const books = [
    mkBook({ id: 'r', status: 'reading' }),
    mkBook({ id: 'f', favourite: true, genres: ['Fantasy', 'Romance'] }),
    mkBook({ id: 'd', status: 'finished', genres: ['Fantasy'] }),
    mkBook({ id: 'p', status: 'paused' }),
  ];
  const v = buildShelves(books, [], []);
  expect(v.map(s => s.id)).toEqual(['reading', 'favourites', 'tbr', 'genre:Fantasy', 'paused', 'finished']);
  expect(v.find(s => s.id === 'genre:Fantasy')!.books.map(b => b.id).sort()).toEqual(['d', 'f']);
  expect(buildShelves([], [], [])).toEqual([]);
});

test('custom shelves keep order, show when empty, and search filters everything', () => {
  const a = mkBook({ id: 'a', title: 'Alpha' });
  const b = mkBook({ id: 'b', title: 'Beta', author: 'Zed' });
  const shelves = [{ id: 's1', name: 'Mine', description: '', sortOrder: 0, createdAt: 1 },
    { id: 's2', name: 'Empty', description: '', sortOrder: 1, createdAt: 2 }];
  const sb = [{ shelfId: 's1', bookId: 'a', sortPosition: 1 }, { shelfId: 's1', bookId: 'b', sortPosition: 0 }];
  const all = buildShelves([a, b], shelves, sb);
  expect(all.find(s => s.id === 's1')!.books.map(x => x.id)).toEqual(['b', 'a']);
  expect(all.find(s => s.id === 's2')!.books).toEqual([]);
  const q = buildShelves([a, b], shelves, sb, 'zed');
  expect(q.map(s => s.id)).toEqual(['tbr', 's1']);
  expect(q.every(s => s.books.every(x => x.id === 'b'))).toBe(true);
});

test('import helpers', () => {
  expect(detectFormat('My Book.EPUB')).toBe('epub');
  expect(detectFormat('x.pdf')).toBe('pdf');
  expect(detectFormat('x.docx')).toBeNull();
  expect(titleFromFileName('The_Great__Gatsby.epub')).toBe('The Great Gatsby');
  expect(titleFromFileName('.pdf')).toBe('Untitled');
});
