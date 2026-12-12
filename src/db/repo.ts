import {
  AppSettings, Book, Bookmark, DEFAULT_PROFILE, DEFAULT_SETTINGS, Feedback, FeedbackAction, FONT_MAX, FONT_MIN,
  Highlight, HighlightColour, JournalEntry, LINE_MAX, LINE_MIN, MARGIN_MAX, MARGIN_MIN, MemoryCard, Progress,
  ReadingSession, ReaderFont, Shelf, ShelfBook, TasteProfile,
} from '../domain/types';
import { parseCover } from '../domain/cover';
import { normalizeIsbn } from '../domain/physical';
import type { SqlExecutor, SqlValue } from './types';

export const newId = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

function parseList(v: unknown): string[] {
  if (typeof v !== 'string') return [];
  try {
    const a = JSON.parse(v);
    return Array.isArray(a) ? a.filter(x => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
const j = (a: string[]): string => JSON.stringify(a);

type Row = Record<string, SqlValue>;

function toBook(r: Row): Book {
  return {
    id: String(r.id),
    title: String(r.title),
    author: String(r.author ?? ''),
    description: String(r.description ?? ''),
    format: r.format === 'pdf' ? 'pdf' : r.format === 'physical' ? 'physical' : 'epub',
    filePath: r.file_path == null ? null : String(r.file_path),
    coverPath: r.cover_path == null ? null : String(r.cover_path),
    genres: parseList(r.genres),
    tags: parseList(r.tags),
    moods: parseList(r.moods),
    pages: r.pages == null ? null : Number(r.pages),
    status: r.status as Book['status'],
    rating: r.rating == null ? null : Number(r.rating),
    favourite: Number(r.favourite) === 1,
    createdAt: Number(r.created_at),
    lastReadAt: r.last_read_at == null ? null : Number(r.last_read_at),
    finishedAt: r.finished_at == null ? null : Number(r.finished_at),
    cover: parseCover(r.cover),
    ownership: r.ownership === 'borrowed' || r.ownership === 'wishlist' ? r.ownership : 'owned',
    isbn: r.isbn == null ? null : String(r.isbn),
    publisher: String(r.publisher ?? ''),
    pubYear: r.pub_year == null ? null : Number(r.pub_year),
    currentPage: r.current_page == null ? null : Number(r.current_page),
    notes: String(r.notes ?? ''),
  };
}

// ---------- books ----------
export async function listBooks(db: SqlExecutor): Promise<Book[]> {
  const rows = await db.all<Row>('SELECT * FROM books ORDER BY created_at DESC');
  return rows.map(toBook);
}

export type NewBook = { title: string; format: 'epub' | 'pdf'; filePath: string } &
  Partial<Pick<Book, 'author' | 'pages'>>;

export async function addBook(db: SqlExecutor, b: NewBook, now = Date.now()): Promise<string> {
  const id = newId();
  await db.run(
    `INSERT INTO books (id, title, author, format, file_path, pages, created_at)
     VALUES (?,?,?,?,?,?,?)`,
    [id, b.title, b.author ?? '', b.format, b.filePath, b.pages ?? null, now],
  );
  return id;
}

export interface PhysicalInput {
  title: string; author?: string; genres?: string[]; isbn?: string | null; publisher?: string; pubYear?: number | null;
  pages?: number | null; currentPage?: number | null; description?: string; notes?: string; status?: Book['status'];
  cover?: Book['cover']; favourite?: boolean;
}

/** Adds a hard-copy book: format physical, ownership owned, no file. Returns the new id. */
export async function addPhysicalBook(db: SqlExecutor, b: PhysicalInput, now = Date.now()): Promise<string> {
  const id = newId();
  const pages = b.pages ?? null;
  let current = b.currentPage ?? null;
  if (current != null && pages) current = Math.min(current, pages);
  let status = b.status ?? 'tbr';
  if (pages && current != null && current >= pages && current > 0) status = 'finished';
  else if (current != null && current > 0 && status === 'tbr') status = 'reading';
  await db.run(
    `INSERT INTO books (id,title,author,description,format,file_path,genres,pages,status,favourite,created_at,finished_at,
       cover,ownership,isbn,publisher,pub_year,current_page,notes)
     VALUES (?,?,?,?, 'physical', NULL, ?,?,?,?,?,?,?, 'owned', ?,?,?,?,?)`,
    [id, b.title.trim() || 'Untitled', (b.author ?? '').trim(), b.description ?? '', j(b.genres ?? []), pages, status,
      b.favourite ? 1 : 0, now, status === 'finished' ? now : null, b.cover ? JSON.stringify(b.cover) : null,
      normalizeIsbn(b.isbn), (b.publisher ?? '').trim(), b.pubYear ?? null, current, b.notes ?? ''],
  );
  return id;
}

export async function updateBook(db: SqlExecutor, b: Book, now = Date.now()): Promise<void> {
  // finished_at is stamped the first time a book becomes Finished and then kept.
  await db.run(
    `UPDATE books SET title=?, author=?, description=?, genres=?, tags=?, moods=?, pages=?,
       status=?, rating=?, favourite=?, last_read_at=?, cover=?,
       isbn=?, publisher=?, pub_year=?, current_page=?, notes=?,
       finished_at = CASE WHEN ? = 'finished' THEN COALESCE(finished_at, ?) ELSE finished_at END
       WHERE id=?`,
    [
      b.title.trim() || 'Untitled', b.author.trim(), b.description, j(b.genres), j(b.tags),
      j(b.moods), b.pages, b.status, b.rating, b.favourite ? 1 : 0, b.lastReadAt, b.cover ? JSON.stringify(b.cover) : null,
      normalizeIsbn(b.isbn), b.publisher.trim(), b.pubYear, b.currentPage, b.notes, b.status, now, b.id,
    ],
  );
}

export async function deleteBook(db: SqlExecutor, id: string): Promise<void> {
  await db.run('DELETE FROM books WHERE id=?', [id]);
}

// ---------- shelves ----------
export async function listShelves(db: SqlExecutor): Promise<Shelf[]> {
  const rows = await db.all<Row>('SELECT * FROM shelves ORDER BY sort_order, created_at');
  return rows.map(r => ({
    id: String(r.id), name: String(r.name), description: String(r.description ?? ''),
    sortOrder: Number(r.sort_order), createdAt: Number(r.created_at),
  }));
}

export async function createShelf(db: SqlExecutor, name: string, now = Date.now()): Promise<string> {
  const id = newId();
  const rows = await db.all<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM shelves');
  const next = (rows[0]?.m ?? -1) + 1;
  await db.run('INSERT INTO shelves (id,name,sort_order,created_at) VALUES (?,?,?,?)', [id, name.trim(), next, now]);
  return id;
}

export async function renameShelf(db: SqlExecutor, id: string, name: string): Promise<void> {
  await db.run('UPDATE shelves SET name=? WHERE id=?', [name.trim(), id]);
}

export async function deleteShelf(db: SqlExecutor, id: string): Promise<void> {
  await db.run('DELETE FROM shelves WHERE id=?', [id]);
}

export async function listShelfBooks(db: SqlExecutor): Promise<ShelfBook[]> {
  const rows = await db.all<Row>('SELECT * FROM shelf_books ORDER BY shelf_id, sort_position');
  return rows.map(r => ({
    shelfId: String(r.shelf_id), bookId: String(r.book_id), sortPosition: Number(r.sort_position),
  }));
}

export async function addToShelf(db: SqlExecutor, shelfId: string, bookId: string): Promise<void> {
  const rows = await db.all<{ m: number | null }>(
    'SELECT MAX(sort_position) AS m FROM shelf_books WHERE shelf_id=?', [shelfId]);
  const next = (rows[0]?.m ?? -1) + 1;
  await db.run('INSERT OR IGNORE INTO shelf_books (shelf_id,book_id,sort_position) VALUES (?,?,?)',
    [shelfId, bookId, next]);
}

export async function removeFromShelf(db: SqlExecutor, shelfId: string, bookId: string): Promise<void> {
  await db.run('DELETE FROM shelf_books WHERE shelf_id=? AND book_id=?', [shelfId, bookId]);
}

/** Swap a book with its neighbour in a shelf. dir -1 = left, +1 = right. */
export async function moveInShelf(db: SqlExecutor, shelfId: string, bookId: string, dir: -1 | 1): Promise<void> {
  const rows = await db.all<Row>(
    'SELECT book_id FROM shelf_books WHERE shelf_id=? ORDER BY sort_position, rowid', [shelfId]);
  const ids = rows.map(r => String(r.book_id));
  const i = ids.indexOf(bookId);
  const k = i + dir;
  if (i < 0 || k < 0 || k >= ids.length) return;
  [ids[i], ids[k]] = [ids[k], ids[i]];
  for (let p = 0; p < ids.length; p++) {
    await db.run('UPDATE shelf_books SET sort_position=? WHERE shelf_id=? AND book_id=?', [p, shelfId, ids[p]]);
  }
}

// ---------- journal ----------
function toEntry(r: Row): JournalEntry {
  return {
    id: String(r.id), bookId: r.book_id == null ? null : String(r.book_id), body: String(r.body),
    mood: r.mood == null ? null : String(r.mood), rating: r.rating == null ? null : Number(r.rating),
    tags: parseList(r.tags), createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
  };
}

export async function listJournal(db: SqlExecutor): Promise<JournalEntry[]> {
  return (await db.all<Row>('SELECT * FROM journal_entries ORDER BY created_at DESC')).map(toEntry);
}

export type JournalInput = Pick<JournalEntry, 'bookId' | 'body' | 'mood' | 'rating' | 'tags'>;

export async function addJournal(db: SqlExecutor, e: JournalInput, now = Date.now()): Promise<string> {
  const id = newId();
  await db.run(
    `INSERT INTO journal_entries (id,book_id,body,mood,rating,tags,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    [id, e.bookId, e.body, e.mood, e.rating, j(e.tags), now, now]);
  return id;
}

export async function updateJournal(db: SqlExecutor, id: string, e: JournalInput, now = Date.now()): Promise<void> {
  await db.run(
    'UPDATE journal_entries SET book_id=?, body=?, mood=?, rating=?, tags=?, updated_at=? WHERE id=?',
    [e.bookId, e.body, e.mood, e.rating, j(e.tags), now, id]);
}

export async function deleteJournal(db: SqlExecutor, id: string): Promise<void> {
  await db.run('DELETE FROM journal_entries WHERE id=?', [id]);
}

// ---------- taste profile ----------
export async function getProfile(db: SqlExecutor): Promise<TasteProfile> {
  const rows = await db.all<Row>('SELECT * FROM taste_profile WHERE id=1');
  const r = rows[0];
  if (!r) return { ...DEFAULT_PROFILE };
  const lp = String(r.length_pref);
  return {
    favouriteGenres: parseList(r.favourite_genres),
    avoidGenres: parseList(r.avoid_genres),
    favouriteAuthors: parseList(r.favourite_authors),
    moods: parseList(r.moods),
    lengthPref: lp === 'short' || lp === 'medium' || lp === 'long' ? lp : 'any',
    resetAt: r.reset_at == null ? null : Number(r.reset_at),
  };
}

export async function saveProfile(db: SqlExecutor, p: TasteProfile): Promise<void> {
  await db.run(
    `INSERT INTO taste_profile (id,favourite_genres,avoid_genres,favourite_authors,moods,length_pref,reset_at)
     VALUES (1,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET favourite_genres=excluded.favourite_genres,
       avoid_genres=excluded.avoid_genres, favourite_authors=excluded.favourite_authors,
       moods=excluded.moods, length_pref=excluded.length_pref, reset_at=excluded.reset_at`,
    [j(p.favouriteGenres), j(p.avoidGenres), j(p.favouriteAuthors), j(p.moods), p.lengthPref, p.resetAt]);
}

// ---------- feedback ----------
export async function addFeedback(db: SqlExecutor, bookId: string, action: FeedbackAction,
  reason: string | null = null, now = Date.now()): Promise<void> {
  await db.run('INSERT INTO recommendation_feedback (book_id,action,reason,created_at) VALUES (?,?,?,?)',
    [bookId, action, reason, now]);
}

export async function listFeedback(db: SqlExecutor): Promise<Feedback[]> {
  const rows = await db.all<Row>('SELECT * FROM recommendation_feedback ORDER BY id');
  return rows.map(r => ({
    bookId: String(r.book_id), action: r.action as FeedbackAction,
    reason: r.reason == null ? null : String(r.reason), createdAt: Number(r.created_at),
  }));
}

/** Clears learned feedback and the taste profile. Books, ratings and notes are untouched. */
export async function resetTaste(db: SqlExecutor, now = Date.now()): Promise<void> {
  await db.run('DELETE FROM recommendation_feedback');
  await db.run('DELETE FROM taste_profile');
  await saveProfile(db, { ...DEFAULT_PROFILE, resetAt: now });
}

// ---------- settings ----------
export async function getSettings(db: SqlExecutor): Promise<AppSettings> {
  const rows = await db.all<Row>('SELECT key, value FROM settings');
  const m: Record<string, string> = {};
  rows.forEach(r => { m[String(r.key)] = String(r.value); });
  const theme = m.theme === 'midnight' || m.theme === 'paper' ? m.theme : 'walnut';
  const rt = m.readerTheme === 'sepia' || m.readerTheme === 'dark' || m.readerTheme === 'amoled' ? m.readerTheme : 'light';
  const rf: ReaderFont = m.readerFont === 'sans' || m.readerFont === 'mono' ? m.readerFont : 'serif';
  const num = (v: string | undefined, d: number, lo: number, hi: number): number => {
    const n = parseInt(v ?? '', 10);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  const fs = parseInt(m.readerFontSize ?? '', 10);
  return {
    theme,
    layout: m.layout === 'grid' || m.layout === 'list' || m.layout === 'wall' ? m.layout : DEFAULT_SETTINGS.layout,
    woodType: (['walnut', 'oak', 'cherry', 'ebony', 'pine'].includes(m.woodType) ? m.woodType : 'auto') as AppSettings['woodType'],
    wallpaper: (['stripes', 'dots', 'panel'].includes(m.wallpaper) ? m.wallpaper : 'plain') as AppSettings['wallpaper'],
    lighting: (['candle', 'moon', 'dim'].includes(m.lighting) ? m.lighting : 'warm') as AppSettings['lighting'],
    reducedMotion: m.reducedMotion === '1',
    readerTheme: rt,
    readerFontSize: Number.isFinite(fs) ? Math.min(FONT_MAX, Math.max(FONT_MIN, fs)) : DEFAULT_SETTINGS.readerFontSize,
    readerFont: rf,
    readerLineHeight: num(m.readerLineHeight, DEFAULT_SETTINGS.readerLineHeight, LINE_MIN, LINE_MAX),
    readerMargin: num(m.readerMargin, DEFAULT_SETTINGS.readerMargin, MARGIN_MIN, MARGIN_MAX),
    userName: m.userName !== undefined ? m.userName.slice(0, 30) : DEFAULT_SETTINGS.userName,
    monthlyGoal: num(m.monthlyGoal, DEFAULT_SETTINGS.monthlyGoal, 1, 50),
    yearlyGoal: num(m.yearlyGoal, DEFAULT_SETTINGS.yearlyGoal, 1, 365),
  };
}

export async function setSetting(db: SqlExecutor, key: keyof AppSettings, value: string | boolean | number): Promise<void> {
  const v = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
  await db.run('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, v]);
}

// ---------- reading progress ----------
function toProgress(r: Row): Progress {
  return {
    bookId: String(r.book_id), locator: r.locator == null ? null : String(r.locator),
    percentage: Number(r.percentage), chapter: r.chapter == null ? null : String(r.chapter),
    updatedAt: Number(r.updated_at),
  };
}

export async function listProgress(db: SqlExecutor): Promise<Progress[]> {
  return (await db.all<Row>('SELECT * FROM reading_progress')).map(toProgress);
}

export async function saveProgress(db: SqlExecutor, bookId: string, locator: string | null,
  percentage: number, chapter: string | null, now = Date.now()): Promise<void> {
  const pct = Math.min(1, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
  await db.run(
    `INSERT INTO reading_progress (book_id,locator,percentage,chapter,last_read_at,updated_at)
     VALUES (?,?,?,?,?,?)
     ON CONFLICT(book_id) DO UPDATE SET locator=excluded.locator, percentage=excluded.percentage,
       chapter=excluded.chapter, last_read_at=excluded.last_read_at, updated_at=excluded.updated_at`,
    [bookId, locator, pct, chapter, now, now]);
}

// ---------- bookmarks ----------
export async function listBookmarks(db: SqlExecutor): Promise<Bookmark[]> {
  const rows = await db.all<Row>('SELECT * FROM bookmarks ORDER BY created_at');
  return rows.map(r => ({
    id: String(r.id), bookId: String(r.book_id), locator: String(r.locator),
    label: String(r.label ?? ''), createdAt: Number(r.created_at),
  }));
}

export async function addBookmark(db: SqlExecutor, bookId: string, locator: string, label: string, now = Date.now()): Promise<string> {
  const id = newId();
  await db.run('INSERT INTO bookmarks (id,book_id,locator,label,created_at) VALUES (?,?,?,?,?)', [id, bookId, locator, label, now]);
  return id;
}

export async function deleteBookmark(db: SqlExecutor, id: string): Promise<void> {
  await db.run('DELETE FROM bookmarks WHERE id=?', [id]);
}

// ---------- highlights ----------
export async function listHighlights(db: SqlExecutor): Promise<Highlight[]> {
  const rows = await db.all<Row>('SELECT * FROM highlights ORDER BY created_at');
  return rows.map(r => ({
    id: String(r.id), bookId: String(r.book_id), locator: String(r.locator), text: String(r.text),
    colour: (['amber', 'rose', 'green', 'blue'].includes(String(r.colour)) ? String(r.colour) : 'amber') as HighlightColour,
    note: r.note == null ? null : String(r.note), createdAt: Number(r.created_at),
  }));
}

export async function addHighlight(db: SqlExecutor, bookId: string, locator: string, text: string,
  colour: HighlightColour, now = Date.now()): Promise<string> {
  const id = newId();
  await db.run('INSERT INTO highlights (id,book_id,locator,text,colour,created_at) VALUES (?,?,?,?,?,?)',
    [id, bookId, locator, text, colour, now]);
  return id;
}

export async function setHighlightNote(db: SqlExecutor, id: string, note: string | null): Promise<void> {
  await db.run('UPDATE highlights SET note=? WHERE id=?', [note && note.trim() ? note.trim() : null, id]);
}

export async function deleteHighlight(db: SqlExecutor, id: string): Promise<void> {
  await db.run('DELETE FROM highlights WHERE id=?', [id]);
}

// ---------- reading sessions ----------
export async function startSession(db: SqlExecutor, bookId: string, now = Date.now()): Promise<string> {
  const id = newId();
  await db.run('INSERT INTO reading_sessions (id,book_id,started_at,ended_at,duration_sec) VALUES (?,?,?,?,0)', [id, bookId, now, now]);
  return id;
}

/** Heartbeat and final call are the same: keeps ended_at/duration current so a killed app loses at most one beat. */
export async function touchSession(db: SqlExecutor, id: string, now = Date.now()): Promise<void> {
  await db.run('UPDATE reading_sessions SET ended_at=?, duration_sec=MAX(0, (? - started_at) / 1000) WHERE id=?', [now, now, id]);
}

export async function listSessions(db: SqlExecutor): Promise<ReadingSession[]> {
  const rows = await db.all<Row>('SELECT * FROM reading_sessions ORDER BY started_at');
  return rows.map(r => ({
    id: String(r.id), bookId: r.book_id == null ? null : String(r.book_id), startedAt: Number(r.started_at),
    endedAt: r.ended_at == null ? null : Number(r.ended_at), durationSec: Number(r.duration_sec ?? 0),
  }));
}

// ---------- memory cards ----------
export async function listMemoryCards(db: SqlExecutor): Promise<MemoryCard[]> {
  const rows = await db.all<Row>('SELECT * FROM memory_cards ORDER BY completed_at DESC');
  return rows.map(r => ({
    bookId: String(r.book_id), completedAt: Number(r.completed_at),
    favouriteQuote: r.favourite_quote == null ? null : String(r.favourite_quote),
    thoughts: String(r.thoughts ?? ''), mood: r.mood == null ? null : String(r.mood),
    createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
  }));
}

export type CardInput = Pick<MemoryCard, 'favouriteQuote' | 'thoughts' | 'mood'> & { completedAt?: number };

export async function saveMemoryCard(db: SqlExecutor, bookId: string, c: CardInput, now = Date.now()): Promise<void> {
  const quote = c.favouriteQuote && c.favouriteQuote.trim() ? c.favouriteQuote.trim() : null;
  await db.run(
    `INSERT INTO memory_cards (book_id,completed_at,favourite_quote,thoughts,mood,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?)
     ON CONFLICT(book_id) DO UPDATE SET favourite_quote=excluded.favourite_quote, thoughts=excluded.thoughts,
       mood=excluded.mood, completed_at=COALESCE(?, memory_cards.completed_at), updated_at=excluded.updated_at`,
    [bookId, c.completedAt ?? now, quote, c.thoughts.trim(), c.mood, now, now, c.completedAt ?? null]);
}

export async function deleteMemoryCard(db: SqlExecutor, bookId: string): Promise<void> {
  await db.run('DELETE FROM memory_cards WHERE book_id=?', [bookId]);
}

// ---------- achievements ----------
export async function listAchievements(db: SqlExecutor): Promise<{ id: string; unlockedAt: number }[]> {
  const rows = await db.all<Row>('SELECT id, unlocked_at FROM achievements ORDER BY unlocked_at');
  return rows.map(r => ({ id: String(r.id), unlockedAt: Number(r.unlocked_at) }));
}

export async function unlockAchievements(db: SqlExecutor, ids: string[], now = Date.now()): Promise<void> {
  for (const id of ids) {
    await db.run('INSERT OR IGNORE INTO achievements (id, unlocked_at) VALUES (?,?)', [id, now]);
  }
}
