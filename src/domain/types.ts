export type BookStatus = 'tbr' | 'reading' | 'finished' | 'paused';
export type BookFormat = 'epub' | 'pdf' | 'physical';
export type DigitalFormat = 'epub' | 'pdf';
export type Ownership = 'owned' | 'borrowed' | 'wishlist';
export type LengthPref = 'any' | 'short' | 'medium' | 'long';
export type FeedbackAction = 'like' | 'not_for_me' | 'already_read' | 'hide' | 'more_like_this';

import type { CoverDesign } from './cover';

export interface Book {
  id: string;
  title: string;
  author: string;
  description: string;
  format: BookFormat;
  filePath: string | null; // null for physical books
  coverPath: string | null;
  genres: string[];
  tags: string[];
  moods: string[];
  pages: number | null;
  status: BookStatus;
  rating: number | null; // 1..5
  favourite: boolean;
  createdAt: number;
  lastReadAt: number | null;
  finishedAt: number | null;
  cover: CoverDesign | null;
  ownership: Ownership;
  isbn: string | null; // normalised ISBN-13
  publisher: string;
  pubYear: number | null;
  currentPage: number | null; // physical books: where she is
  notes: string;
}

export interface Shelf {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  createdAt: number;
}

export interface ShelfBook {
  shelfId: string;
  bookId: string;
  sortPosition: number;
}

export interface JournalEntry {
  id: string;
  bookId: string | null;
  body: string;
  mood: string | null;
  rating: number | null;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TasteProfile {
  favouriteGenres: string[];
  avoidGenres: string[];
  favouriteAuthors: string[];
  moods: string[];
  lengthPref: LengthPref;
  resetAt: number | null;
}

export interface Feedback {
  bookId: string;
  action: FeedbackAction;
  reason: string | null;
  createdAt: number;
}

export type ReaderTheme = 'light' | 'sepia' | 'dark' | 'amoled';
export type ReaderFont = 'serif' | 'sans' | 'mono';

export interface AppSettings {
  theme: ThemeKey;
  layout: 'shelf' | 'grid' | 'list' | 'wall';
  woodType: 'auto' | 'walnut' | 'oak' | 'cherry' | 'ebony' | 'pine';
  wallpaper: 'plain' | 'stripes' | 'dots' | 'panel';
  lighting: 'warm' | 'candle' | 'moon' | 'dim';
  reducedMotion: boolean;
  readerTheme: ReaderTheme;
  readerFontSize: number; // percent, 70..220
  readerFont: ReaderFont;
  readerLineHeight: number; // percent, 120..200
  readerMargin: number; // px, 0..48
  userName: string;
  monthlyGoal: number; // books per month
  yearlyGoal: number; // books per year
}

export const LINE_MIN = 120;
export const LINE_MAX = 200;
export const MARGIN_MIN = 0;
export const MARGIN_MAX = 48;
export const FONT_MIN = 70;
export const FONT_MAX = 220;

export interface Progress {
  bookId: string;
  locator: string | null; // EPUB CFI
  percentage: number; // 0..1
  chapter: string | null;
  updatedAt: number;
}

export interface Bookmark {
  id: string;
  bookId: string;
  locator: string;
  label: string;
  createdAt: number;
}

export type HighlightColour = 'amber' | 'rose' | 'green' | 'blue';
export const HIGHLIGHT_COLOURS: Record<HighlightColour, string> = {
  amber: '#f2b632', rose: '#e8788a', green: '#6dbf7a', blue: '#6aa7e8',
};

export interface Highlight {
  id: string;
  bookId: string;
  locator: string;
  text: string;
  colour: HighlightColour;
  note: string | null;
  createdAt: number;
}

export type ThemeKey = 'walnut' | 'midnight' | 'paper';

export const GENRES = [
  'Romance', 'Fantasy', 'Mystery', 'Thriller', 'Fiction', 'Non-fiction',
  'Sci-Fi', 'Historical', 'Horror', 'Classics', 'Poetry', 'Self-help',
] as const;

export const MOODS = [
  'comforting', 'heartbreaking', 'adventurous', 'thrilling',
  'thoughtful', 'cosy', 'dark', 'funny',
] as const;

export const STATUS_LABEL: Record<BookStatus, string> = {
  tbr: 'To be read',
  reading: 'Reading',
  finished: 'Finished',
  paused: 'Paused',
};

export const DEFAULT_PROFILE: TasteProfile = {
  favouriteGenres: [],
  avoidGenres: [],
  favouriteAuthors: [],
  moods: [],
  lengthPref: 'any',
  resetAt: null,
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'walnut',
  layout: 'shelf',
  woodType: 'auto',
  wallpaper: 'plain',
  lighting: 'warm',
  reducedMotion: false,
  readerTheme: 'light',
  readerFontSize: 100,
  readerFont: 'serif',
  readerLineHeight: 150,
  readerMargin: 16,
  userName: 'Ashima',
  monthlyGoal: 2,
  yearlyGoal: 24,
};

export interface MemoryCard {
  bookId: string;
  completedAt: number;
  favouriteQuote: string | null;
  thoughts: string;
  mood: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ReadingSession {
  id: string;
  bookId: string | null;
  startedAt: number;
  endedAt: number | null;
  durationSec: number;
}
