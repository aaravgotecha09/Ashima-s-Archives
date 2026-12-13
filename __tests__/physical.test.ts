import { applyPage, findDuplicate, normalizeIsbn, progressOf, validateDraft } from '../src/domain/physical';
import { buildShelves } from '../src/domain/shelves';
import { matchIntent, parseIntent } from '../src/domain/intent';
import { recommend } from '../src/recommender/engine';
import { mkBook, profile } from './helpers/fixtures';

describe('ISBN', () => {
  test('valid ISBN-13 and ISBN-10 (with hyphens/spaces/X) normalise to ISBN-13', () => {
    expect(normalizeIsbn('978-0-441-17271-9')).toBe('9780441172719');
    expect(normalizeIsbn('0441172717')).toBe('9780441172719'); // ISBN-10 of Dune
    expect(normalizeIsbn(' 0 8044 2957 X ')).toBe('9780804429573');
    expect(normalizeIsbn('9780441172719')).toBe('9780441172719');
  });
  test('wrong check digit, wrong length, junk and blanks are rejected', () => {
    expect(normalizeIsbn('9780441172718')).toBeNull();
    expect(normalizeIsbn('0441172718')).toBeNull();
    expect(normalizeIsbn('12345')).toBeNull();
    expect(normalizeIsbn('abcdefghijklm')).toBeNull();
    expect(normalizeIsbn('')).toBeNull();
    expect(normalizeIsbn(null)).toBeNull();
  });
});

describe('duplicate detection', () => {
  const dune = mkBook({ id: 'd', title: 'Dune', author: 'Frank Herbert', isbn: '9780441172719', format: 'physical' });
  const emma = mkBook({ id: 'e', title: 'The Emma', author: 'Jane Austen' });
  const books = [dune, emma];

  test('ISBN match wins, including ISBN-10 vs ISBN-13 and different titles', () => {
    expect(findDuplicate(books, { isbn: '0441172717', title: 'Totally different', author: '' })).toMatchObject({ reason: 'isbn', book: { id: 'd' } });
    expect(findDuplicate(books, { isbn: '978-0-441-17271-9', title: 'x', author: 'y' })?.reason).toBe('isbn');
  });
  test('without an ISBN, title and author decide; punctuation, case and a leading article are ignored', () => {
    expect(findDuplicate(books, { title: ' dune! ', author: 'frank HERBERT' })).toMatchObject({ reason: 'title-author', book: { id: 'd' } });
    expect(findDuplicate(books, { title: 'Emma', author: 'Jane Austen' })?.book.id).toBe('e'); // "The" ignored
    expect(findDuplicate(books, { title: 'Dune', author: '' })?.book.id).toBe('d'); // blank author still warns
  });
  test('different author or title is not a duplicate; two different ISBNs are different editions', () => {
    expect(findDuplicate(books, { title: 'Dune', author: 'Someone Else' })).toBeNull();
    expect(findDuplicate(books, { title: 'Dune Messiah', author: 'Frank Herbert' })).toBeNull();
    expect(findDuplicate(books, { isbn: '9780747532743', title: 'Dune', author: 'Frank Herbert' })).toBeNull();
    expect(findDuplicate(books, { title: '', author: '' })).toBeNull();
  });
  test('editing a book ignores itself', () => {
    expect(findDuplicate(books, { isbn: '9780441172719', title: 'Dune', author: 'Frank Herbert' }, 'd')).toBeNull();
  });
});

describe('reading progress for hard copies', () => {
  const b = mkBook({ format: 'physical', pages: 200, status: 'tbr' });
  test('percentage is current page over total pages, clamped', () => {
    expect(progressOf({ ...b, currentPage: 50 }, [])).toBe(0.25);
    expect(progressOf({ ...b, currentPage: 999 }, [])).toBe(1);
    expect(progressOf({ ...b, currentPage: null }, [])).toBe(0);
    expect(progressOf({ ...b, pages: null, currentPage: 50 }, [])).toBe(0);
    expect(progressOf({ ...b, status: 'finished' }, [])).toBe(1);
  });
  test('digital books still use the reader progress', () => {
    const d = mkBook({ id: 'dd' });
    expect(progressOf(d, [{ bookId: 'dd', locator: null, percentage: 0.4, chapter: null, updatedAt: 1 }])).toBe(0.4);
    expect(progressOf(d, [])).toBe(0);
  });
  test('typing a page starts reading, finishing at the last page, and moves back out of finished', () => {
    expect(applyPage(b, 10)).toMatchObject({ currentPage: 10, status: 'reading' });
    expect(applyPage(b, 0)).toMatchObject({ currentPage: 0, status: 'tbr' });
    expect(applyPage(b, 200)).toMatchObject({ currentPage: 200, status: 'finished' });
    expect(applyPage(b, 5000)).toMatchObject({ currentPage: 200, status: 'finished' });
    expect(applyPage({ ...b, status: 'finished', currentPage: 200 }, 150)).toMatchObject({ currentPage: 150, status: 'reading' });
    expect(applyPage({ ...b, pages: null }, 80)).toMatchObject({ currentPage: 80, status: 'reading' });
    expect(applyPage({ ...b, currentPage: 40 }, null).currentPage).toBeNull();
    expect(applyPage(b, -5).currentPage).toBe(0);
  });
});

describe('form validation', () => {
  const ok = { title: 'Dune', author: '', isbn: '', publisher: '', year: '', pages: '', currentPage: '' };
  test('accepts a minimal and a full valid form', () => {
    expect(validateDraft(ok)).toBeNull();
    expect(validateDraft({ ...ok, isbn: '978-0-441-17271-9', year: '1965', pages: '612', currentPage: '100' })).toBeNull();
  });
  test('rejects each kind of bad input with a specific message', () => {
    expect(validateDraft({ ...ok, title: '  ' })).toMatch(/title/);
    expect(validateDraft({ ...ok, isbn: '123' })).toMatch(/ISBN/);
    expect(validateDraft({ ...ok, year: '65' })).toMatch(/year/);
    expect(validateDraft({ ...ok, year: '3000' }, 2026)).toMatch(/year/);
    expect(validateDraft({ ...ok, pages: '0' })).toMatch(/pages/);
    expect(validateDraft({ ...ok, pages: '12.5' })).toMatch(/pages/);
    expect(validateDraft({ ...ok, currentPage: '-1' })).toMatch(/Current page/);
    expect(validateDraft({ ...ok, pages: '100', currentPage: '101' })).toMatch(/more than the total/);
  });
});

describe('integration with shelves, search and recommendations', () => {
  const phys = mkBook({ id: 'p', title: 'Hard Fantasy', format: 'physical', filePath: null, genres: ['Fantasy'], pages: 300 });
  const dig = mkBook({ id: 'g', title: 'Digital Fantasy', genres: ['Fantasy'] });

  test('a Hard-Copy Books shelf appears only when there are physical books, and they also sit in normal shelves', () => {
    expect(buildShelves([dig], [], []).map(s => s.id)).not.toContain('hardcopy');
    const v = buildShelves([dig, phys], [], []);
    expect(v.find(s => s.id === 'hardcopy')!.books.map(b => b.id)).toEqual(['p']);
    expect(v.find(s => s.id === 'tbr')!.books.map(b => b.id).sort()).toEqual(['g', 'p']);
  });

  test('smart search understands hard copy and ebook words', () => {
    expect(parseIntent('my hard copy fantasy')).toMatchObject({ format: 'physical', genres: ['Fantasy'] });
    expect(parseIntent('hardcopy books').understood).toContain('hard-copy books');
    expect(matchIntent([dig, phys], parseIntent('hard-copy fantasy')).map(b => b.id)).toEqual(['p']);
    expect(matchIntent([dig, phys], parseIntent('ebook fantasy')).map(b => b.id)).toEqual(['g']);
  });

  test('physical books are recommended like any other, using genre and page count', () => {
    const horror = mkBook({ id: 'h', genres: ['Horror'], pages: 900 });
    const r = recommend([horror, phys], profile({ favouriteGenres: ['Fantasy'] }), []);
    expect(r.items[0].book.id).toBe('p');
    expect(r.items[0].reasons.join()).toContain('Fantasy');
    // total pages of a hard copy feed the length preference
    const short = mkBook({ id: 's', format: 'physical', filePath: null, pages: 150 });
    const long = mkBook({ id: 'l', format: 'physical', filePath: null, pages: 800 });
    expect(recommend([long, short], profile({ lengthPref: 'short' }), []).items[0].book.id).toBe('s');
  });

  test('a physical book she rated highly lifts its genre for other recommendations', () => {
    const read = mkBook({ format: 'physical', status: 'finished', rating: 5, genres: ['Mystery'], filePath: null });
    const other = mkBook({ genres: ['Mystery'] });
    const noise = mkBook({ genres: ['Horror'] });
    expect(recommend([read, noise, other], profile(), []).items[0].book.id).toBe(other.id);
  });

  test('only books in her library are ever recommended, and finished ones come back only in reread mode', () => {
    const fin = mkBook({ id: 'f', format: 'physical', status: 'finished', rating: 5, genres: ['Fantasy'], filePath: null });
    const lib = [phys, dig, fin];
    const normal = recommend(lib, profile({ favouriteGenres: ['Fantasy'] }), []);
    expect(normal.items.every(i => lib.some(b => b.id === i.book.id))).toBe(true);
    expect(normal.items.map(i => i.book.id)).not.toContain('f');
    const again = recommend(lib, profile({ favouriteGenres: ['Fantasy'] }), [], { mode: 'reread' });
    expect(again.items.map(i => i.book.id)).toEqual(['f']);
    expect(again.items[0].reasons.join()).toContain('read again');
  });

  test('reread mode still respects Not for me and Hide, but not "already read"', () => {
    const fin = mkBook({ id: 'f', status: 'finished', rating: 4, genres: ['Fantasy'] });
    const fb = (action: any) => [{ bookId: 'f', action, reason: null, createdAt: 1 }];
    expect(recommend([fin], profile(), fb('already_read'), { mode: 'reread' }).items).toHaveLength(1);
    expect(recommend([fin], profile(), fb('not_for_me'), { mode: 'reread' }).items).toHaveLength(0);
    expect(recommend([fin], profile(), fb('hide'), { mode: 'reread' }).items).toHaveLength(0);
  });
});
