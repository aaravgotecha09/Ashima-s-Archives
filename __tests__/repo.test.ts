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

  expect(await repo.getSettings(db)).toEqual({ theme: 'walnut', layout: 'shelf', reducedMotion: false, readerTheme: 'light', readerFontSize: 100 });
  await repo.setSetting(db, 'theme', 'paper');
  await repo.setSetting(db, 'reducedMotion', true);
  await repo.setSetting(db, 'theme', 'midnight');
  expect(await repo.getSettings(db)).toEqual({ theme: 'midnight', layout: 'shelf', reducedMotion: true, readerTheme: 'light', readerFontSize: 100 });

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
