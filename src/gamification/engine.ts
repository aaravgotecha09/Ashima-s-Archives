import type { Book, Highlight, JournalEntry, MemoryCard, ReadingSession, Shelf } from '../domain/types';

/**
 * Everything here is derived from data already on the phone. Pure functions; `now` is always passed in.
 * XP is based on minutes read (EPUBs have no fixed page count), not pages.
 */
export const MIN_DAY_SECONDS = 300; // a day counts toward a streak after 5 minutes of reading

export interface Snapshot {
  books: Book[];
  sessions: ReadingSession[];
  highlights: Highlight[];
  journal: JournalEntry[];
  cards: MemoryCard[];
  shelves: Shelf[];
}

// ---------- dates ----------
const pad = (n: number): string => String(n).padStart(2, '0');
export const dayKey = (ts: number): string => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const startOfDay = (ts: number): Date => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d; };
const addDays = (d: Date, n: number): Date => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
/** Monday 00:00 of the week containing ts (local time). */
export function weekStart(ts: number): Date {
  const d = startOfDay(ts);
  return addDays(d, -((d.getDay() + 6) % 7));
}

// ---------- daily activity, streaks ----------
export function dailySeconds(sessions: ReadingSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) m.set(dayKey(s.startedAt), (m.get(dayKey(s.startedAt)) ?? 0) + s.durationSec);
  return m;
}

export function streaks(daily: Map<string, number>, now: number): { current: number; longest: number } {
  const active = (d: Date): boolean => (daily.get(dayKey(d.getTime())) ?? 0) >= MIN_DAY_SECONDS;
  // current: today may still be empty (the day is not over), so start from yesterday in that case
  let cursor = startOfDay(now);
  if (!active(cursor)) cursor = addDays(cursor, -1);
  let current = 0;
  while (active(cursor)) { current++; cursor = addDays(cursor, -1); }
  // longest: walk sorted active days
  const days = [...daily.entries()].filter(([, v]) => v >= MIN_DAY_SECONDS).map(([k]) => k).sort();
  let longest = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const k of days) {
    const [y, mo, d] = k.split('-').map(Number);
    const cur = new Date(y, mo - 1, d);
    run = prev && dayKey(addDays(prev, 1).getTime()) === k ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = cur;
  }
  return { current, longest: Math.max(longest, current) };
}

// ---------- XP, levels, tree, decorations ----------
export function computeXp(s: Snapshot): { total: number; parts: { label: string; xp: number }[] } {
  const minutes = Math.floor(s.sessions.reduce((a, x) => a + x.durationSec, 0) / 60);
  const finished = s.books.filter(b => b.status === 'finished').length;
  const parts = [
    { label: 'Minutes read (2 XP each)', xp: minutes * 2 },
    { label: 'Books finished (100 XP each)', xp: finished * 100 },
    { label: 'Highlights (10 XP each)', xp: s.highlights.length * 10 },
    { label: 'Memory Cards (20 XP each)', xp: s.cards.length * 20 },
    { label: 'Journal entries (5 XP each)', xp: s.journal.length * 5 },
  ];
  return { total: parts.reduce((a, p) => a + p.xp, 0), parts };
}

/** XP needed to reach level L: 50 * L * (L - 1). Level 2 at 100, level 3 at 300, level 4 at 600... */
export const xpForLevel = (level: number): number => 50 * level * (level - 1);

export function levelFor(xp: number): { level: number; into: number; needed: number; fraction: number } {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const base = xpForLevel(level);
  const needed = xpForLevel(level + 1) - base;
  return { level, into: xp - base, needed, fraction: (xp - base) / needed };
}

export const TREE_STAGES = [
  { minLevel: 1, emoji: '🌱', name: 'Seed' },
  { minLevel: 2, emoji: '🌿', name: 'Sprout' },
  { minLevel: 4, emoji: '🪴', name: 'Sapling' },
  { minLevel: 6, emoji: '🌳', name: 'Young tree' },
  { minLevel: 9, emoji: '🌲', name: 'Great tree' },
  { minLevel: 12, emoji: '🌸', name: 'Blooming tree' },
];
export const treeStage = (level: number): { emoji: string; name: string; next: number | null } => {
  const i = TREE_STAGES.reduce((acc, st, idx) => (level >= st.minLevel ? idx : acc), 0);
  return { emoji: TREE_STAGES[i].emoji, name: TREE_STAGES[i].name, next: TREE_STAGES[i + 1]?.minLevel ?? null };
};

export const DECORATIONS = [
  { id: 'plant', emoji: '🪴', name: 'Reading-nook plant', level: 2 },
  { id: 'globe', emoji: '🌍', name: 'Antique globe', level: 4 },
  { id: 'candle', emoji: '🕯️', name: 'Candle', level: 6 },
  { id: 'owl', emoji: '🦉', name: 'Library owl', level: 8 },
  { id: 'trophy', emoji: '🏆', name: 'Brass trophy', level: 10 },
];

// ---------- achievements ----------
interface Derived {
  totalSec: number; longestSessionSec: number; sessionCount: number; finished: Book[]; genresFinished: number;
  longestStreak: number; highlights: number; cards: number; journal: number; customShelves: number;
  night: boolean; early: boolean;
}

export interface Achievement { id: string; title: string; description: string; icon: string; test: (d: Derived) => boolean }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_session', title: 'First Page', description: 'Open the reader and read', icon: '📖', test: d => d.sessionCount >= 1 },
  { id: 'hour_1', title: 'First Hour', description: 'Read for 1 hour in total', icon: '⏳', test: d => d.totalSec >= 3600 },
  { id: 'hour_10', title: 'Ten Hours', description: 'Read for 10 hours in total', icon: '🕰️', test: d => d.totalSec >= 36000 },
  { id: 'hour_50', title: 'Fifty Hours', description: 'Read for 50 hours in total', icon: '🏛️', test: d => d.totalSec >= 180000 },
  { id: 'night_owl', title: 'Midnight Reader', description: 'Start a reading session between midnight and 4 am', icon: '🌙', test: d => d.night },
  { id: 'early_bird', title: 'Early Bird', description: 'Start a reading session between 5 and 8 am', icon: '🌅', test: d => d.early },
  { id: 'marathon', title: 'Marathon', description: 'Read for 2 hours in one session', icon: '🏃', test: d => d.longestSessionSec >= 7200 },
  { id: 'streak_3', title: 'On a Roll', description: 'Read 3 days in a row', icon: '🔥', test: d => d.longestStreak >= 3 },
  { id: 'streak_7', title: 'Week Warrior', description: 'Read 7 days in a row', icon: '🗓️', test: d => d.longestStreak >= 7 },
  { id: 'streak_30', title: 'Unbroken', description: 'Read 30 days in a row', icon: '💎', test: d => d.longestStreak >= 30 },
  { id: 'finish_1', title: 'First Finish', description: 'Finish your first book', icon: '🎉', test: d => d.finished.length >= 1 },
  { id: 'finish_5', title: 'Bookworm', description: 'Finish 5 books', icon: '🐛', test: d => d.finished.length >= 5 },
  { id: 'finish_10', title: 'Library Regular', description: 'Finish 10 books', icon: '📚', test: d => d.finished.length >= 10 },
  { id: 'finish_25', title: 'Devoted Reader', description: 'Finish 25 books', icon: '👑', test: d => d.finished.length >= 25 },
  { id: 'explorer', title: 'Genre Explorer', description: 'Finish books in 5 different genres', icon: '🧭', test: d => d.genresFinished >= 5 },
  { id: 'quotes_10', title: 'Quote Collector', description: 'Save 10 highlights', icon: '✨', test: d => d.highlights >= 10 },
  { id: 'card_1', title: 'Memory Keeper', description: 'Create your first Memory Card', icon: '🗃️', test: d => d.cards >= 1 },
  { id: 'journal_5', title: 'Journal Keeper', description: 'Write 5 journal entries', icon: '✒️', test: d => d.journal >= 5 },
  { id: 'shelves_3', title: 'Shelf Builder', description: 'Create 3 custom shelves', icon: '🪵', test: d => d.customShelves >= 3 },
];

function derive(s: Snapshot, now: number): Derived {
  const finished = s.books.filter(b => b.status === 'finished');
  const hours = s.sessions.map(x => new Date(x.startedAt).getHours());
  return {
    totalSec: s.sessions.reduce((a, x) => a + x.durationSec, 0),
    longestSessionSec: s.sessions.reduce((a, x) => Math.max(a, x.durationSec), 0),
    sessionCount: s.sessions.length,
    finished,
    genresFinished: new Set(finished.flatMap(b => b.genres.map(g => g.toLowerCase()))).size,
    longestStreak: streaks(dailySeconds(s.sessions), now).longest,
    highlights: s.highlights.length, cards: s.cards.length, journal: s.journal.length, customShelves: s.shelves.length,
    night: hours.some(h => h >= 0 && h < 4),
    early: hours.some(h => h >= 5 && h < 8),
  };
}

export const earnedAchievements = (s: Snapshot, now: number): string[] => {
  const d = derive(s, now);
  return ACHIEVEMENTS.filter(a => a.test(d)).map(a => a.id);
};

// ---------- quests and goals ----------
export interface Quest { id: string; title: string; progress: number; target: number; done: boolean }

export function weeklyQuests(s: Snapshot, now: number): Quest[] {
  const ws = weekStart(now).getTime();
  const inWeek = s.sessions.filter(x => x.startedAt >= ws);
  const daily = dailySeconds(inWeek);
  const days = [...daily.values()].filter(v => v >= MIN_DAY_SECONDS).length;
  const mins = Math.floor(inWeek.reduce((a, x) => a + x.durationSec, 0) / 60);
  const hl = s.highlights.filter(h => h.createdAt >= ws).length;
  const mk = (id: string, title: string, progress: number, target: number): Quest =>
    ({ id, title, progress: Math.min(progress, target), target, done: progress >= target });
  return [
    mk('days3', 'Read on 3 different days', days, 3),
    mk('mins120', 'Read for 2 hours this week', mins, 120),
    mk('hl5', 'Save 5 highlights', hl, 5),
  ];
}

export function finishedIn(books: Book[], from: number, to: number): Book[] {
  return books.filter(b => b.status === 'finished' && b.finishedAt != null && b.finishedAt >= from && b.finishedAt < to);
}

export function goalProgress(books: Book[], now: number, monthlyGoal: number, yearlyGoal: number): {
  month: { done: number; goal: number }; year: { done: number; goal: number };
} {
  const d = new Date(now);
  const m0 = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const m1 = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  const y0 = new Date(d.getFullYear(), 0, 1).getTime();
  const y1 = new Date(d.getFullYear() + 1, 0, 1).getTime();
  return {
    month: { done: finishedIn(books, m0, m1).length, goal: monthlyGoal },
    year: { done: finishedIn(books, y0, y1).length, goal: yearlyGoal },
  };
}

// ---------- calendar heatmap ----------
export interface HeatCell { key: string; seconds: number; level: 0 | 1 | 2 | 3 | 4; future: boolean }

/** weeks x 7 grid (columns are weeks, oldest first; rows Monday..Sunday). */
export function heatmap(daily: Map<string, number>, now: number, weeks = 12): HeatCell[][] {
  const start = addDays(weekStart(now), -7 * (weeks - 1));
  const today = startOfDay(now).getTime();
  const out: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let r = 0; r < 7; r++) {
      const d = addDays(start, w * 7 + r);
      const secs = daily.get(dayKey(d.getTime())) ?? 0;
      const mins = secs / 60;
      const level = secs <= 0 ? 0 : mins < 10 ? 1 : mins < 30 ? 2 : mins < 60 ? 3 : 4;
      col.push({ key: dayKey(d.getTime()), seconds: secs, level, future: d.getTime() > today });
    }
    out.push(col);
  }
  return out;
}

// ---------- Wrapped ----------
export type WrappedPeriod = { kind: 'month'; year: number; month: number } | { kind: 'year'; year: number };

export interface Wrapped {
  label: string;
  books: Book[];
  minutes: number;
  daysRead: number;
  sessions: number;
  longestSessionMin: number;
  topGenre: string | null;
  topMood: string | null;
  averageRating: number | null;
  topBook: Book | null;
  highlights: number;
  busiestWeekday: string | null;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function top(counts: Map<string, number>): string | null {
  let best: string | null = null;
  let n = 0;
  for (const [k, v] of [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))) if (v > n) { best = k; n = v; }
  return best;
}

export function wrapped(p: WrappedPeriod, s: Snapshot): Wrapped {
  const from = p.kind === 'month' ? new Date(p.year, p.month, 1).getTime() : new Date(p.year, 0, 1).getTime();
  const to = p.kind === 'month' ? new Date(p.year, p.month + 1, 1).getTime() : new Date(p.year + 1, 0, 1).getTime();
  const sess = s.sessions.filter(x => x.startedAt >= from && x.startedAt < to);
  const books = finishedIn(s.books, from, to);
  const secsByBook = new Map<string, number>();
  sess.forEach(x => { if (x.bookId) secsByBook.set(x.bookId, (secsByBook.get(x.bookId) ?? 0) + x.durationSec); });
  const genres = new Map<string, number>();
  const moods = new Map<string, number>();
  books.forEach(b => {
    b.genres.forEach(g => genres.set(g, (genres.get(g) ?? 0) + 1));
    b.moods.forEach(m => moods.set(m, (moods.get(m) ?? 0) + 1));
  });
  const rated = books.filter(b => b.rating != null);
  const weekday = new Map<string, number>();
  sess.forEach(x => { const k = WEEKDAYS[new Date(x.startedAt).getDay()]; weekday.set(k, (weekday.get(k) ?? 0) + x.durationSec); });
  const ranked = [...books].sort((a, b) =>
    (b.rating ?? 0) - (a.rating ?? 0) || (secsByBook.get(b.id) ?? 0) - (secsByBook.get(a.id) ?? 0) || a.title.localeCompare(b.title));
  return {
    label: p.kind === 'month' ? `${MONTHS[p.month]} ${p.year}` : String(p.year),
    books,
    minutes: Math.floor(sess.reduce((a, x) => a + x.durationSec, 0) / 60),
    daysRead: new Set(sess.filter(x => x.durationSec >= 60).map(x => dayKey(x.startedAt))).size,
    sessions: sess.length,
    longestSessionMin: Math.floor(sess.reduce((a, x) => Math.max(a, x.durationSec), 0) / 60),
    topGenre: top(genres),
    topMood: top(moods),
    averageRating: rated.length ? Math.round((rated.reduce((a, b) => a + (b.rating ?? 0), 0) / rated.length) * 10) / 10 : null,
    topBook: ranked[0] ?? null,
    highlights: s.highlights.filter(h => h.createdAt >= from && h.createdAt < to).length,
    busiestWeekday: top(weekday),
  };
}

// ---------- Book DNA ----------
const ARCHETYPE: Record<string, string> = {
  romance: 'Romantic', fantasy: 'Dreamer', mystery: 'Detective', thriller: 'Thrill-Seeker', fiction: 'Storyteller',
  'non-fiction': 'Curious Mind', 'sci-fi': 'Explorer', historical: 'Time Traveller', horror: 'Brave Soul',
  classics: 'Traditionalist', poetry: 'Wordsmith', 'self-help': 'Grower',
};
const MOOD_ADJ: Record<string, string> = {
  comforting: 'Cosy', heartbreaking: 'Tender', adventurous: 'Bold', thrilling: 'Electric',
  thoughtful: 'Reflective', cosy: 'Cosy', dark: 'Moonlit', funny: 'Playful',
};

export interface Dna {
  enough: boolean;
  label: string | null;
  genres: { name: string; share: number }[];
  moods: { name: string; share: number }[];
  averageRating: number | null;
  booksConsidered: number;
}

/** Needs at least 3 books that carry genres. A book counts 1, +1 if rated 4+, +1 if favourite. */
export function bookDna(books: Book[]): Dna {
  const withGenres = books.filter(b => b.genres.length > 0 && (b.status === 'finished' || b.rating != null || b.favourite));
  const pool = withGenres.length >= 3 ? withGenres : books.filter(b => b.genres.length > 0);
  if (pool.length < 3) return { enough: false, label: null, genres: [], moods: [], averageRating: null, booksConsidered: pool.length };
  const g = new Map<string, number>();
  const m = new Map<string, number>();
  for (const b of pool) {
    const w = 1 + ((b.rating ?? 0) >= 4 ? 1 : 0) + (b.favourite ? 1 : 0);
    b.genres.forEach(x => g.set(x, (g.get(x) ?? 0) + w));
    b.moods.forEach(x => m.set(x, (m.get(x) ?? 0) + w));
  }
  const share = (mp: Map<string, number>): { name: string; share: number }[] => {
    const total = [...mp.values()].reduce((a, v) => a + v, 0) || 1;
    return [...mp.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5)
      .map(([name, v]) => ({ name, share: Math.round((v / total) * 100) }));
  };
  const genres = share(g);
  const moods = share(m);
  const arche = ARCHETYPE[genres[0].name.toLowerCase()] ?? 'Reader';
  const adj = moods[0] ? MOOD_ADJ[moods[0].name.toLowerCase()] : undefined;
  const rated = pool.filter(b => b.rating != null);
  return {
    enough: true,
    label: `The ${adj ? adj + ' ' : ''}${arche}`,
    genres, moods,
    averageRating: rated.length ? Math.round((rated.reduce((a, b) => a + (b.rating ?? 0), 0) / rated.length) * 10) / 10 : null,
    booksConsidered: pool.length,
  };
}

export function timeline(books: Book[]): { book: Book; at: number }[] {
  return books.filter(b => b.status === 'finished' && b.finishedAt != null)
    .map(b => ({ book: b, at: b.finishedAt as number })).sort((a, b) => a.at - b.at);
}
