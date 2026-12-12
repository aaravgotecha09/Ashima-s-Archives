import { migrate, MIGRATIONS, SAFE_REBUILD } from '../src/db/schema';
import { createTestDb } from './helpers/testdb';
import type { SqlExecutor } from '../src/db/types';

/** A database at schema version 4 holding data in EVERY table that references books. */
async function populatedV4(): Promise<SqlExecutor> {
  const db = createTestDb();
  await db.run('PRAGMA foreign_keys = ON');
  for (let v = 0; v < 4; v++) for (const st of MIGRATIONS[v]) await db.run(st);
  await db.run('PRAGMA user_version = 4');
  const run = (sql: string, p: any[] = []) => db.run(sql, p);
  await run("INSERT INTO books (id,title,author,format,file_path,genres,pages,status,rating,favourite,created_at,last_read_at,finished_at,cover) VALUES ('b1','Dune','Herbert','epub','/d.epub','[\"Sci-Fi\"]',612,'finished',5,1,100,200,300,'{\"palette\":2,\"pattern\":\"plain\",\"symbol\":null}')");
  await run("INSERT INTO books (id,title,author,format,file_path,created_at) VALUES ('b2','Emma','Austen','pdf','/e.pdf',101)");
  await run("INSERT INTO books (id,title,format,file_path,created_at) VALUES ('b3','Untitled scan','epub','/u.epub',102)");
  await run("INSERT INTO shelves (id,name,sort_order,created_at) VALUES ('s1','Rainy',0,1)");
  await run("INSERT INTO shelf_books VALUES ('s1','b1',0),('s1','b2',1)");
  await run("INSERT INTO reading_progress (book_id,locator,percentage,chapter,last_read_at,updated_at) VALUES ('b1','cfi',0.5,'Ch 3',1,1)");
  await run("INSERT INTO bookmarks VALUES ('bm1','b1','cfi','mark',1)");
  await run("INSERT INTO highlights (id,book_id,locator,text,colour,note,created_at) VALUES ('h1','b1','cfi','text','rose','note',1)");
  await run("INSERT INTO journal_entries (id,book_id,body,tags,created_at,updated_at) VALUES ('j1','b1','Loved it','[]',1,1)");
  await run("INSERT INTO recommendation_feedback (book_id,action,created_at) VALUES ('b2','like',1)");
  await run("INSERT INTO reading_sessions (id,book_id,started_at,ended_at,duration_sec) VALUES ('rs1','b1',1,2,60)");
  await run("INSERT INTO memory_cards (book_id,completed_at,favourite_quote,thoughts,mood,created_at,updated_at) VALUES ('b1',300,'a line','good','cosy',1,1)");
  await run("INSERT INTO achievements VALUES ('first_session',1)");
  await run("INSERT INTO settings VALUES ('theme','paper')");
  await run("INSERT INTO taste_profile (id,favourite_genres) VALUES (1,'[\"Fantasy\"]')");
  return db;
}

const count = async (db: SqlExecutor, t: string): Promise<number> => Number((await db.all<{ c: number }>(`SELECT count(*) AS c FROM ${t}`))[0].c);
const TABLES = ['books', 'shelves', 'shelf_books', 'reading_progress', 'bookmarks', 'highlights', 'journal_entries',
  'recommendation_feedback', 'reading_sessions', 'memory_cards', 'achievements', 'settings', 'taste_profile'];

test('the physical-book migration is registered as a safe rebuild', () => {
  expect(MIGRATIONS.length).toBeGreaterThanOrEqual(5);
  expect(SAFE_REBUILD.has(4)).toBe(true);
});

test('upgrading a populated database keeps every row in every table and every field of every book', async () => {
  const db = await populatedV4();
  const before: Record<string, number> = {};
  for (const t of TABLES) before[t] = await count(db, t);
  const booksBefore = await db.all<any>('SELECT * FROM books ORDER BY id');

  await migrate(db);

  for (const t of TABLES) expect({ t, n: await count(db, t) }).toEqual({ t, n: before[t] });
  const booksAfter = await db.all<any>('SELECT * FROM books ORDER BY id');
  for (let i = 0; i < booksBefore.length; i++) {
    for (const [k, v] of Object.entries(booksBefore[i])) expect({ id: booksAfter[i].id, k, v: booksAfter[i][k] }).toEqual({ id: booksAfter[i].id, k, v });
  }
  // new columns take their defaults on old rows
  expect(booksAfter[0]).toMatchObject({ ownership: 'owned', isbn: null, publisher: '', pub_year: null, current_page: null, notes: '' });
  // child data still points at the right books
  expect(await db.all('SELECT shelf_id, book_id FROM shelf_books ORDER BY book_id')).toEqual([{ shelf_id: 's1', book_id: 'b1' }, { shelf_id: 's1', book_id: 'b2' }]);
  expect((await db.all<any>("SELECT thoughts FROM memory_cards WHERE book_id='b1'"))[0].thoughts).toBe('good');
  expect((await db.all<any>('PRAGMA user_version'))[0].user_version).toBe(MIGRATIONS.length);
  expect(await db.all('PRAGMA foreign_key_check')).toEqual([]);
  expect((await db.all<any>('PRAGMA foreign_keys'))[0].foreign_keys).toBe(1); // enforcement restored
  expect((await db.all<any>("SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_books_status','idx_books_isbn')")).length).toBe(2);
});

test('after the upgrade: physical books need no file, digital books still do, cascades still work', async () => {
  const db = await populatedV4();
  await migrate(db);
  await db.run("INSERT INTO books (id,title,format,created_at) VALUES ('p1','Hardcopy','physical',1)");
  await expect(db.run("INSERT INTO books (id,title,format,created_at) VALUES ('x','No file','epub',1)")).rejects.toBeTruthy();
  await expect(db.run("INSERT INTO books (id,title,format,file_path,created_at) VALUES ('y','Bad','mobi','/y',1)")).rejects.toBeTruthy();
  await expect(db.run("INSERT INTO books (id,title,format,created_at,ownership) VALUES ('z','Bad','physical',1,'stolen')")).rejects.toBeTruthy();
  await expect(db.run("INSERT INTO books (id,title,format,created_at,current_page) VALUES ('w','Bad','physical',1,-3)")).rejects.toBeTruthy();
  await db.run("DELETE FROM books WHERE id='b1'"); // foreign keys enforced again: children go
  expect(await count(db, 'highlights')).toBe(0);
  expect(await count(db, 'shelf_books')).toBe(1);
  expect(await count(db, 'journal_entries')).toBe(1); // journal keeps the entry, link cleared
  expect((await db.all<any>("SELECT book_id FROM journal_entries"))[0].book_id).toBeNull();
});

test('ISBN is unique across books but many books may have none', async () => {
  const db = await populatedV4();
  await migrate(db);
  await db.run("INSERT INTO books (id,title,format,created_at,isbn) VALUES ('p1','A','physical',1,'9780441172719')");
  await db.run("INSERT INTO books (id,title,format,created_at) VALUES ('p2','B','physical',1)");
  await db.run("INSERT INTO books (id,title,format,created_at) VALUES ('p3','C','physical',1)");
  await expect(db.run("INSERT INTO books (id,title,format,created_at,isbn) VALUES ('p4','D','physical',1,'9780441172719')")).rejects.toBeTruthy();
});

test('FAILURE: an error mid-migration rolls everything back, keeps data, and restores foreign keys', async () => {
  const db = await populatedV4();
  await db.run('CREATE TABLE books_new (x INTEGER)'); // makes the migration fail at its first statement
  const before: Record<string, number> = {};
  for (const t of TABLES) before[t] = await count(db, t);
  await expect(migrate(db)).rejects.toBeTruthy();
  for (const t of TABLES) expect({ t, n: await count(db, t) }).toEqual({ t, n: before[t] });
  expect((await db.all<any>('PRAGMA user_version'))[0].user_version).toBe(4);
  expect((await db.all<any>('PRAGMA foreign_keys'))[0].foreign_keys).toBe(1);
  expect((await db.all<any>("SELECT format FROM books WHERE id='b1'"))[0].format).toBe('epub');
  // the database is still usable and the same upgrade succeeds once the obstacle is gone
  await db.run('DROP TABLE books_new');
  await migrate(db);
  expect((await db.all<any>('PRAGMA user_version'))[0].user_version).toBe(MIGRATIONS.length);
  expect(await count(db, 'shelf_books')).toBe(2);
});

test('SAFETY NET: a rebuild that would lose child rows is detected, rolled back and reported', async () => {
  const db = await populatedV4();
  const lossy: string[][] = [...MIGRATIONS.slice(0, 4), [...MIGRATIONS[4], 'DELETE FROM shelf_books']]; // simulates cascade data loss
  await expect(migrate(db, lossy)).rejects.toThrow(/number of rows in "shelf_books"/);
  expect(await count(db, 'shelf_books')).toBe(2);
  expect(await count(db, 'books')).toBe(3);
  expect((await db.all<any>('PRAGMA user_version'))[0].user_version).toBe(4);
  expect((await db.all<any>('PRAGMA foreign_keys'))[0].foreign_keys).toBe(1);
});

test('SAFETY NET: a rebuild that leaves broken references is detected and rolled back', async () => {
  const db = await populatedV4();
  const broken: string[][] = [...MIGRATIONS.slice(0, 4), [...MIGRATIONS[4], "DELETE FROM books WHERE id='b2'", "INSERT INTO shelf_books VALUES ('s1','ghost',9)"]];
  await expect(migrate(db, broken)).rejects.toBeTruthy();
  expect(await count(db, 'books')).toBe(3);
  expect(await count(db, 'shelf_books')).toBe(2);
});

test('the version bump is atomic with the migration: a failed migration never advances user_version', async () => {
  const db = createTestDb();
  const bad: string[][] = [['CREATE TABLE t (a INTEGER)'], ['CREATE TABLE u (a INTEGER)', 'THIS IS NOT SQL']];
  await expect(migrate(db, bad, new Set())).rejects.toBeTruthy();
  expect((await db.all<any>('PRAGMA user_version'))[0].user_version).toBe(1); // first applied, second rolled back
  expect((await db.all<any>("SELECT name FROM sqlite_master WHERE name='u'")).length).toBe(0);
});

test('a fresh install and a v4 upgrade end with an identical books table', async () => {
  const fresh = createTestDb();
  await migrate(fresh);
  const up = await populatedV4();
  await migrate(up);
  const cols = async (d: SqlExecutor) => (await d.all<any>('PRAGMA table_info(books)')).map(c => `${c.name}:${c.type}:${c.notnull}`);
  expect(await cols(up)).toEqual(await cols(fresh));
});
