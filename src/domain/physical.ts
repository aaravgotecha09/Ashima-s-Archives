import type { Book, Progress } from './types';

export const HARD_COPY_LABEL = 'One of your hard-copy books';
export const isPhysical = (b: Pick<Book, 'format'>): boolean => b.format === 'physical';

// ---------- ISBN ----------
const isbn10Ok = (d: string): boolean => {
  if (!/^\d{9}[\dX]$/.test(d)) return false;
  const sum = [...d].reduce((a, c, i) => a + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
  return sum % 11 === 0;
};
const isbn13Ok = (d: string): boolean => {
  if (!/^\d{13}$/.test(d)) return false;
  const sum = [...d].reduce((a, c, i) => a + Number(c) * (i % 2 === 0 ? 1 : 3), 0);
  return sum % 10 === 0;
};
const to13 = (isbn10: string): string => {
  const core = `978${isbn10.slice(0, 9)}`;
  const sum = [...core].reduce((a, c, i) => a + Number(c) * (i % 2 === 0 ? 1 : 3), 0);
  return core + String((10 - (sum % 10)) % 10);
};

/** Returns the ISBN-13 for a valid ISBN-10 or ISBN-13 (hyphens and spaces allowed), else null. */
export function normalizeIsbn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = raw.replace(/[\s-]/g, '').toUpperCase();
  if (isbn13Ok(d)) return d;
  if (isbn10Ok(d)) return to13(d);
  return null;
}

// ---------- duplicates ----------
const norm = (s: string): string =>
  s.toLowerCase().replace(/^(the|a|an)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();

export interface DuplicateHit { book: Book; reason: 'isbn' | 'title-author' }

/**
 * Checks ISBN first. Without an ISBN on both sides, falls back to title + author:
 * same title, and authors equal or at least one author blank.
 * `ignoreId` lets an edit skip the book being edited.
 */
export function findDuplicate(
  books: Book[], cand: { isbn?: string | null; title: string; author: string }, ignoreId?: string,
): DuplicateHit | null {
  const pool = books.filter(b => b.id !== ignoreId);
  const isbn = normalizeIsbn(cand.isbn);
  if (isbn) {
    const hit = pool.find(b => b.isbn === isbn);
    if (hit) return { book: hit, reason: 'isbn' };
  }
  const t = norm(cand.title);
  const a = norm(cand.author);
  if (!t) return null;
  const hit = pool.find(b => {
    if (isbn && b.isbn) return false; // both have ISBNs and they differ: different editions, not duplicates
    if (norm(b.title) !== t) return false;
    const ba = norm(b.author);
    return !a || !ba || a === ba;
  });
  return hit ? { book: hit, reason: 'title-author' } : null;
}

// ---------- progress ----------
/** Fraction 0..1 for any book. Physical: current page over total pages. Digital: the reader's saved progress. */
export function progressOf(b: Book, progress: Progress[]): number {
  if (b.format === 'physical') {
    if (b.status === 'finished') return 1;
    if (!b.pages || b.currentPage == null) return 0;
    return Math.min(1, Math.max(0, b.currentPage / b.pages));
  }
  return progress.find(p => p.bookId === b.id)?.percentage ?? 0;
}

/**
 * Applies a typed current page to a physical book: clamps to 0..total, starts reading automatically,
 * and finishes when the last page is reached. A blank value clears the page.
 */
export function applyPage(b: Book, page: number | null): Book {
  if (page == null || !Number.isFinite(page)) return { ...b, currentPage: null };
  let p = Math.max(0, Math.floor(page));
  if (b.pages && p > b.pages) p = b.pages;
  const next: Book = { ...b, currentPage: p };
  if (b.pages && p >= b.pages && p > 0) return { ...next, status: 'finished' };
  if (p > 0 && (b.status === 'tbr' || b.status === 'paused')) return { ...next, status: 'reading' };
  if (p > 0 && b.status === 'finished') return { ...next, status: 'reading' }; // moved back from the last page
  return next;
}

export const percentLabel = (frac: number): string => `${Math.round(frac * 100)}%`;

// ---------- form validation ----------
export interface PhysicalDraft {
  title: string; author: string; isbn: string; publisher: string; year: string; pages: string; currentPage: string;
}

export function validateDraft(d: PhysicalDraft, nowYear = new Date().getFullYear()): string | null {
  if (!d.title.trim()) return 'Please enter a title.';
  if (d.isbn.trim() && !normalizeIsbn(d.isbn)) return 'That ISBN is not valid. Check the digits, or leave it blank.';
  if (d.year.trim()) {
    const y = Number(d.year);
    if (!Number.isInteger(y) || y < 1000 || y > nowYear + 1) return 'Publication year should be a 4-digit year.';
  }
  const pages = d.pages.trim() ? Number(d.pages) : null;
  if (pages !== null && (!Number.isInteger(pages) || pages < 1 || pages > 20000)) return 'Total pages should be a whole number above 0.';
  if (d.currentPage.trim()) {
    const c = Number(d.currentPage);
    if (!Number.isInteger(c) || c < 0) return 'Current page should be a whole number (0 or more).';
    if (pages !== null && c > pages) return 'Current page cannot be more than the total pages.';
  }
  return null;
}
