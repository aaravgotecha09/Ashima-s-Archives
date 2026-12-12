import { migrate, MIGRATIONS } from '../src/db/schema';
import * as repo from '../src/db/repo';
import { createTestDb } from './helpers/testdb';
import { DEFAULT_PROFILE } from '../src/domain/types';

async function fresh() {
  const db = createTestDb();
  await migrate(db);
  return db;
}

test('migrate is idempotent and sets user_version', async () => {
  const db = await fresh();
  await migrate(db);
  const v = await db.all<{ user_version: number }>('PRAGMA user_version');
  expect(v[0].user_version).toBe(MIGRATIONS.length);
  const t = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'");
  const names = t.map(x => x.name);
  for (const n of ['books', 'shelves', 'shelf_books', 'reading_progress', 'bookmarks', 'highlights',
    'journal_entries', 'taste_profile', 'recommendation_feedback', 'reminders', 'reading_sessions', 'settings']) {
    expect(names).toContain(n);
  }
});

test('add, update, list and delete books with list fields round-tripping', async () => {
  const db = await fresh();
  const id = await repo.addBook(db, { title: 'Dune', format: 'epub', filePath: '/f/dune.epub' }, 5);
  let [b] = await repo.listBooks(db);
  expect(b).toMatchObject({ id, title: 'Dune', status: 'tbr', favourite: false, rating: null, genres: [] });
  await repo.updateBook(db, { ...b, author: 'Herbert', genres: ['Sci-Fi'], tags: ['desert'], moods: ['thoughtful'],
    status: 'finished', rating: 5, favourite: true, pages: 612 });
  [b] = await repo.listBooks(db);
  expect(b).toMatchObject({ author: 'Herbert', genres: ['Sci-Fi'], tags: ['desert'], moods: ['thoughtful'],
    status: 'finished', rating: 5, favourite: true, pages: 612 });
  await repo.deleteBook(db, id);
  expect(await repo.listBooks(db)).toEqual([]);
});

test('empty title falls back to Untitled; invalid rating is rejected by the database', async () => {
  const db = await fresh();
  const id = await repo.addBook(db, { title: 'x', format: 'pdf', filePath: '/p' });
  const [b] = await repo.listBooks(db);
  await repo.updateBook(db, { ...b, title: '   ' });
  expect((await repo.listBooks(db))[0].title).toBe('Untitled');
  await expect(repo.updateBook(db, { ...b, rating: 9 })).rejects.toBeTruthy();
  expect(id).toBeTruthy();
});

test('custom shelves: create, add, reorder, remove, cascade on delete', async () => {
  const db = await fresh();
  const a = await repo.addBook(db, { title: 'A', format: 'epub', filePath: '/a' });
  const b = await repo.addBook(db, { title: 'B', format: 'epub', filePath: '/b' });
  const s = await repo.createShelf(db, '  Rainy days ');
  expect((await repo.listShelves(db))[0].name).toBe('Rainy days');
  await repo.addToShelf(db, s, a);
  await repo.addToShelf(db, s, b);
  await repo.addToShelf(db, s, b); // duplicate ignored
  let sb = await repo.listShelfBooks(db);
  expect(sb.map(x => x.bookId)).toEqual([a, b]);
  await repo.moveInShelf(db, s, b, -1);
  sb = await repo.listShelfBooks(db);
  expect(sb.map(x => x.bookId)).toEqual([b, a]);
  await repo.moveInShelf(db, s, b, -1); // already first: no-op
  expect((await repo.listShelfBooks(db)).map(x => x.bookId)).toEqual([b, a]);
  await repo.removeFromShelf(db, s, a);
  expect(await repo.listShelfBooks(db)).toHaveLength(1);
  await repo.deleteBook(db, b); // cascades
  expect(await repo.listShelfBooks(db)).toHaveLength(0);
  await repo.addToShelf(db, s, (await repo.addBook(db, { title: 'C', format: 'pdf', filePath: '/c' })));
  await repo.deleteShelf(db, s);
  expect(await repo.listShelfBooks(db)).toHaveLength(0);
  expect(await repo.listBooks(db)).toHaveLength(2); // books A and C survive shelf deletion (B was deleted)
});

test('journal CRUD; deleting a book keeps the entry but unlinks it', async () => {
  const db = await fresh();
  const bid = await repo.addBook(db, { title: 'A', format: 'epub', filePath: '/a' });
  const id = await repo.addJournal(db, { bookId: bid, body: 'Loved it', mood: 'cosy', rating: 4, tags: ['x'] }, 10);
  await repo.updateJournal(db, id, { bookId: bid, body: 'Loved it twice', mood: null, rating: 5, tags: [] }, 20);
  let [e] = await repo.listJournal(db);
  expect(e).toMatchObject({ body: 'Loved it twice', rating: 5, mood: null, createdAt: 10, updatedAt: 20 });
  await repo.deleteBook(db, bid);
  [e] = await repo.listJournal(db);
  expect(e.bookId).toBeNull();
  await repo.deleteJournal(db, id);
  expect(await repo.listJournal(db)).toEqual([]);
});

test('taste profile, feedback, settings persist; resetTaste clears learning only', async () => {
  const db = await fresh();
  expect(await repo.getProfile(db)).toEqual(DEFAULT_PROFILE);
  const p = { favouriteGenres: ['Fantasy'], avoidGenres: ['Horror'], favouriteAuthors: ['Le Guin'],
    moods: ['cosy'], lengthPref: 'short' as const, resetAt: null };
  await repo.saveProfile(db, p);
  await repo.saveProfile(db, { ...p, lengthPref: 'long' });
  expect((await repo.getProfile(db)).lengthPref).toBe('long');
  const bid = await repo.addBook(db, { title: 'A', format: 'epub', filePath: '/a' });
  await repo.addFeedback(db, bid, 'like', null, 5);
  expect(await repo.listFeedback(db)).toHaveLength(1);

  expect(await repo.getSettings(db)).toEqual({ theme: 'walnut', layout: 'shelf', woodType: 'auto', wallpaper: 'plain', lighting: 'warm', reducedMotion: false, readerTheme: 'light', readerFontSize: 100, readerFont: 'serif', readerLineHeight: 150, readerMargin: 16, userName: 'Ashima', monthlyGoal: 2, yearlyGoal: 24 });
  await repo.setSetting(db, 'theme', 'paper');
  await repo.setSetting(db, 'reducedMotion', true);
  await repo.setSetting(db, 'theme', 'midnight');
  expect(await repo.getSettings(db)).toEqual({ theme: 'midnight', layout: 'shelf', woodType: 'auto', wallpaper: 'plain', lighting: 'warm', reducedMotion: true, readerTheme: 'light', readerFontSize: 100, readerFont: 'serif', readerLineHeight: 150, readerMargin: 16, userName: 'Ashima', monthlyGoal: 2, yearlyGoal: 24 });

  await repo.resetTaste(db, 99);
  expect(await repo.listFeedback(db)).toEqual([]);
  expect(await repo.getProfile(db)).toEqual({ ...DEFAULT_PROFILE, resetAt: 99 });
  expect(await repo.listBooks(db)).toHaveLength(1);
});

test('reading progress upserts and clamps; bookmarks and highlights CRUD with cascade', async () => {
  const db = await fresh();
  const bid = await repo.addBook(db, { title: 'A', format: 'epub', filePath: '/a' });
  await repo.saveProgress(db, bid, 'epubcfi(/6/4)', 0.25, 'Ch 1', 10);
  await repo.saveProgress(db, bid, 'epubcfi(/6/8)', 7, 'Ch 2', 20); // clamps to 1
  let [p] = await repo.listProgress(db);
  expect(p).toMatchObject({ bookId: bid, locator: 'epubcfi(/6/8)', percentage: 1, chapter: 'Ch 2', updatedAt: 20 });
  await repo.saveProgress(db, bid, null, NaN, null, 30);
  [p] = await repo.listProgress(db);
  expect(p.percentage).toBe(0);
  expect(await repo.listProgress(db)).toHaveLength(1);

  const bm = await repo.addBookmark(db, bid, 'epubcfi(/6/2)', 'Chapter 1', 5);
  expect((await repo.listBookmarks(db))[0]).toMatchObject({ id: bm, locator: 'epubcfi(/6/2)', label: 'Chapter 1' });
  await repo.deleteBookmark(db, bm);
  expect(await repo.listBookmarks(db)).toEqual([]);

  const hl = await repo.addHighlight(db, bid, 'epubcfi(/6/2!/4,/1:0,/1:5)', 'Hello', 'rose', 6);
  expect((await repo.listHighlights(db))[0]).toMatchObject({ id: hl, text: 'Hello', colour: 'rose', note: null });
  await repo.setHighlightNote(db, hl, '  remember this  ');
  expect((await repo.listHighlights(db))[0].note).toBe('remember this');
  await repo.setHighlightNote(db, hl, '   ');
  expect((await repo.listHighlights(db))[0].note).toBeNull();

  await repo.addBookmark(db, bid, 'x', 'y');
  await repo.deleteBook(db, bid); // cascades to progress, bookmarks, highlights
  expect(await repo.listProgress(db)).toEqual([]);
  expect(await repo.listBookmarks(db)).toEqual([]);
  expect(await repo.listHighlights(db)).toEqual([]);
});

test('reader settings persist and font size is clamped', async () => {
  const db = await fresh();
  await repo.setSetting(db, 'readerTheme', 'dark');
  await repo.setSetting(db, 'readerFontSize', 130);
  expect(await repo.getSettings(db)).toMatchObject({ readerTheme: 'dark', readerFontSize: 130 });
  await repo.setSetting(db, 'readerFontSize', 9999);
  expect((await repo.getSettings(db)).readerFontSize).toBe(220);
  await repo.setSetting(db, 'readerTheme', 'nonsense');
  expect((await repo.getSettings(db)).readerTheme).toBe('light');
});

test('migration 2 upgrades an existing version-1 database without losing data', async () => {
  const db = createTestDb();
  await db.run('PRAGMA foreign_keys = ON');
  for (const stmt of MIGRATIONS[0]) await db.run(stmt);
  await db.run('PRAGMA user_version = 1');
  await repo.addBook(db, { title: 'Old book', format: 'epub', filePath: '/o' });
  await migrate(db);
  expect((await db.all<{ user_version: number }>('PRAGMA user_version'))[0].user_version).toBe(MIGRATIONS.length);
  expect(await repo.listBooks(db)).toHaveLength(1);
  expect(await repo.listMemoryCards(db)).toEqual([]);
});

test('reading sessions accumulate duration via heartbeats', async () => {
  const db = await fresh();
  const bid = await repo.addBook(db, { title: 'A', format: 'epub', filePath: '/a' });
  const sid = await repo.startSession(db, bid, 1_000_000);
  await repo.touchSession(db, sid, 1_000_000 + 30_000);
  await repo.touchSession(db, sid, 1_000_000 + 125_000);
  const [s] = await repo.listSessions(db);
  expect(s).toMatchObject({ bookId: bid, startedAt: 1_000_000, endedAt: 1_125_000, durationSec: 125 });
  await repo.deleteBook(db, bid);
  expect((await repo.listSessions(db))[0].bookId).toBeNull(); // history survives, unlinked
});

test('memory cards: upsert keeps the original completion date, quote is trimmed, cascades with the book', async () => {
  const db = await fresh();
  const bid = await repo.addBook(db, { title: 'A', format: 'epub', filePath: '/a' });
  await repo.saveMemoryCard(db, bid, { favouriteQuote: '  A line  ', thoughts: ' Loved it ', mood: 'cosy', completedAt: 500 }, 600);
  await repo.saveMemoryCard(db, bid, { favouriteQuote: '   ', thoughts: 'Still loved it', mood: null }, 900);
  const [c] = await repo.listMemoryCards(db);
  expect(c).toEqual({ bookId: bid, completedAt: 500, favouriteQuote: null, thoughts: 'Still loved it', mood: null, createdAt: 600, updatedAt: 900 });
  await repo.deleteMemoryCard(db, bid);
  expect(await repo.listMemoryCards(db)).toEqual([]);
  await repo.saveMemoryCard(db, bid, { favouriteQuote: null, thoughts: '', mood: null });
  await repo.deleteBook(db, bid);
  expect(await repo.listMemoryCards(db)).toEqual([]);
});

test('reader typography settings persist and are clamped', async () => {
  const db = await fresh();
  await repo.setSetting(db, 'readerFont', 'sans');
  await repo.setSetting(db, 'readerLineHeight', 500);
  await repo.setSetting(db, 'readerMargin', -4);
  await repo.setSetting(db, 'readerTheme', 'amoled');
  expect(await repo.getSettings(db)).toMatchObject({ readerFont: 'sans', readerLineHeight: 200, readerMargin: 0, readerTheme: 'amoled' });
  await repo.setSetting(db, 'readerFont', 'comic');
  expect((await repo.getSettings(db)).readerFont).toBe('serif');
});

test('finished_at is stamped once when a book first becomes Finished; migration 3 backfills', async () => {
  const db = await fresh();
  const id = await repo.addBook(db, { title: 'A', format: 'epub', filePath: '/a' }, 5);
  let [b] = await repo.listBooks(db);
  expect(b.finishedAt).toBeNull();
  await repo.updateBook(db, { ...b, status: 'finished' }, 1000);
  [b] = await repo.listBooks(db);
  expect(b.finishedAt).toBe(1000);
  await repo.updateBook(db, { ...b, status: 'reading' }, 2000);
  await repo.updateBook(db, { ...b, status: 'finished' }, 3000);
  expect((await repo.listBooks(db))[0].finishedAt).toBe(1000); // kept, not overwritten

  const old = createTestDb();
  await old.run('PRAGMA foreign_keys = ON');
  for (const v of [0, 1]) { for (const st of MIGRATIONS[v]) await old.run(st); }
  await old.run('PRAGMA user_version = 2');
  await old.run("INSERT INTO books (id,title,format,file_path,status,created_at,last_read_at) VALUES ('x','Old','epub','/x','finished',10,77)");
  await migrate(old);
  expect((await repo.listBooks(old))[0].finishedAt).toBe(77);
  expect(id).toBeTruthy();
});

test('achievements unlock once; profile settings persist and clamp', async () => {
  const db = await fresh();
  await repo.unlockAchievements(db, ['a', 'b'], 100);
  await repo.unlockAchievements(db, ['b', 'c'], 200);
  expect(await repo.listAchievements(db)).toEqual([{ id: 'a', unlockedAt: 100 }, { id: 'b', unlockedAt: 100 }, { id: 'c', unlockedAt: 200 }]);
  await repo.setSetting(db, 'userName', 'Ashima');
  await repo.setSetting(db, 'monthlyGoal', 0);
  await repo.setSetting(db, 'yearlyGoal', 9999);
  expect(await repo.getSettings(db)).toMatchObject({ userName: 'Ashima', monthlyGoal: 1, yearlyGoal: 365 });
  await repo.setSetting(db, 'userName', '');
  expect((await repo.getSettings(db)).userName).toBe('');
});

test('cover design round-trips and migration 4 upgrades a version-3 database', async () => {
  const db = await fresh();
  const id = await repo.addBook(db, { title: 'A', format: 'epub', filePath: '/a' });
  let [b] = await repo.listBooks(db);
  expect(b.cover).toBeNull();
  await repo.updateBook(db, { ...b, cover: { palette: 3, pattern: 'frame', symbol: '🐉' } });
  [b] = await repo.listBooks(db);
  expect(b.cover).toEqual({ palette: 3, pattern: 'frame', symbol: '🐉' });
  await repo.updateBook(db, { ...b, cover: null });
  expect((await repo.listBooks(db))[0].cover).toBeNull();

  const old = createTestDb();
  await old.run('PRAGMA foreign_keys = ON');
  for (const v of [0, 1, 2]) { for (const st of MIGRATIONS[v]) await old.run(st); }
  await old.run('PRAGMA user_version = 3');
  await old.run("INSERT INTO books (id,title,format,file_path,created_at) VALUES ('x','Old','epub','/x',1)");
  await migrate(old);
  expect((await repo.listBooks(old))[0]).toMatchObject({ title: 'Old', cover: null });
  expect(id).toBeTruthy();
});

test('layout, wood, wallpaper and lighting settings persist and fall back safely', async () => {
  const db = await fresh();
  await repo.setSetting(db, 'layout', 'wall');
  await repo.setSetting(db, 'woodType', 'ebony');
  await repo.setSetting(db, 'wallpaper', 'panel');
  await repo.setSetting(db, 'lighting', 'moon');
  expect(await repo.getSettings(db)).toMatchObject({ layout: 'wall', woodType: 'ebony', wallpaper: 'panel', lighting: 'moon' });
  await repo.setSetting(db, 'woodType', 'plastic');
  await repo.setSetting(db, 'layout', 'carousel');
  expect(await repo.getSettings(db)).toMatchObject({ layout: 'shelf', woodType: 'auto' });
});

describe('physical books (M4B)', () => {
  test('addPhysicalBook stores format physical, ownership owned, no file, normalised ISBN, and every optional field', async () => {
    const db = await fresh();
    const id = await repo.addPhysicalBook(db, {
      title: '  Dune ', author: ' Frank Herbert ', genres: ['Sci-Fi'], isbn: '0-441-17271-7', publisher: ' Ace ', pubYear: 1965,
      pages: 612, currentPage: 100, description: 'Desert planet', notes: 'Gift from mum', cover: { palette: 3, pattern: 'frame', symbol: '🐉' }, favourite: true,
    });
    const [b] = await repo.listBooks(db);
    expect(b).toMatchObject({
      id, title: 'Dune', author: 'Frank Herbert', format: 'physical', filePath: null, ownership: 'owned', genres: ['Sci-Fi'],
      isbn: '9780441172719', publisher: 'Ace', pubYear: 1965, pages: 612, currentPage: 100, status: 'reading',
      description: 'Desert planet', notes: 'Gift from mum', favourite: true, cover: { palette: 3, pattern: 'frame', symbol: '🐉' },
    });
  });

  test('status follows the page: none = not started, partway = reading, last page = finished with a finish date', async () => {
    const db = await fresh();
    await repo.addPhysicalBook(db, { title: 'A' }, 10);
    await repo.addPhysicalBook(db, { title: 'B', pages: 200, currentPage: 50 }, 10);
    await repo.addPhysicalBook(db, { title: 'C', pages: 200, currentPage: 200 }, 77);
    await repo.addPhysicalBook(db, { title: 'D', pages: 200, currentPage: 999 }, 10); // clamped
    const by = Object.fromEntries((await repo.listBooks(db)).map(b => [b.title, b]));
    expect(by.A).toMatchObject({ status: 'tbr', currentPage: null, finishedAt: null });
    expect(by.B).toMatchObject({ status: 'reading', currentPage: 50 });
    expect(by.C).toMatchObject({ status: 'finished', finishedAt: 77 });
    expect(by.D).toMatchObject({ currentPage: 200, status: 'finished' });
  });

  test('a blank or invalid ISBN is stored as none; two books may both have none; a repeated ISBN is rejected', async () => {
    const db = await fresh();
    await repo.addPhysicalBook(db, { title: 'A', isbn: '' });
    await repo.addPhysicalBook(db, { title: 'B', isbn: '123' });
    await repo.addPhysicalBook(db, { title: 'C', isbn: '9780441172719' });
    await expect(repo.addPhysicalBook(db, { title: 'D', isbn: '0441172717' })).rejects.toBeTruthy(); // same book as ISBN-10
    expect((await repo.listBooks(db)).filter(b => b.isbn === null)).toHaveLength(2);
  });

  test('updating a hard copy persists page, notes and the other fields; it can be shelved, favourited and deleted', async () => {
    const db = await fresh();
    const id = await repo.addPhysicalBook(db, { title: 'A', pages: 300 });
    let [b] = await repo.listBooks(db);
    await repo.updateBook(db, { ...b, currentPage: 120, status: 'reading', notes: 'Page 120 is where it gets good', publisher: 'Penguin', pubYear: 2001, favourite: true, rating: 4 });
    [b] = await repo.listBooks(db);
    expect(b).toMatchObject({ currentPage: 120, status: 'reading', notes: 'Page 120 is where it gets good', publisher: 'Penguin', pubYear: 2001, favourite: true, rating: 4, format: 'physical', filePath: null });
    const shelf = await repo.createShelf(db, 'Comfort Reads');
    await repo.addToShelf(db, shelf, id);
    expect((await repo.listShelfBooks(db)).map(x => x.bookId)).toEqual([id]);
    await repo.updateBook(db, { ...b, currentPage: 300, status: 'finished' }, 999);
    expect((await repo.listBooks(db))[0].finishedAt).toBe(999);
    await repo.deleteBook(db, id);
    expect(await repo.listShelfBooks(db)).toEqual([]);
  });

  test('digital books are unaffected: they still need a file and keep their format', async () => {
    const db = await fresh();
    const id = await repo.addBook(db, { title: 'Digital', format: 'pdf', filePath: '/d.pdf' });
    await repo.addPhysicalBook(db, { title: 'Hard' });
    const books = await repo.listBooks(db);
    expect(books.find(b => b.id === id)).toMatchObject({ format: 'pdf', filePath: '/d.pdf', ownership: 'owned', isbn: null, currentPage: null, notes: '' });
    expect(books.find(b => b.title === 'Hard')?.format).toBe('physical');
  });
});
