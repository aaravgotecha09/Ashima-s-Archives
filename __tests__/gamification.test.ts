import {
  ACHIEVEMENTS, bookDna, computeXp, dailySeconds, dayKey, earnedAchievements, goalProgress, heatmap, levelFor, streaks,
  timeline, treeStage, weeklyQuests, weekStart, wrapped, xpForLevel, type Snapshot,
} from '../src/gamification/engine';
import { mkBook } from './helpers/fixtures';
import type { ReadingSession } from '../src/domain/types';

const at = (y: number, m: number, d: number, h = 12, min = 0): number => new Date(y, m - 1, d, h, min).getTime();
let sid = 0;
const sess = (start: number, durationSec: number, bookId: string | null = 'b'): ReadingSession =>
  ({ id: `s${++sid}`, bookId, startedAt: start, endedAt: start + durationSec * 1000, durationSec });
const snap = (p: Partial<Snapshot> = {}): Snapshot => ({ books: [], sessions: [], highlights: [], journal: [], cards: [], shelves: [], ...p });
const NOW = at(2026, 12, 12, 15); // a Saturday

describe('streaks', () => {
  test('consecutive days count; a day under 5 minutes does not', () => {
    const d = dailySeconds([sess(at(2026, 12, 10), 600), sess(at(2026, 12, 11), 400), sess(at(2026, 12, 12, 9), 900)]);
    expect(streaks(d, NOW)).toEqual({ current: 3, longest: 3 });
    const short = dailySeconds([sess(at(2026, 12, 11), 200), sess(at(2026, 12, 12, 9), 900)]);
    expect(streaks(short, NOW).current).toBe(1);
  });

  test('today empty does not break the streak, but a missed yesterday does', () => {
    const keep = dailySeconds([sess(at(2026, 12, 10), 600), sess(at(2026, 12, 11), 600)]);
    expect(streaks(keep, NOW).current).toBe(2);
    const broken = dailySeconds([sess(at(2026, 12, 9), 600), sess(at(2026, 12, 10), 600)]);
    expect(streaks(broken, NOW).current).toBe(0);
    expect(streaks(broken, NOW).longest).toBe(2);
  });

  test('longest streak is found in the past; empty data is zero; month boundaries work', () => {
    expect(streaks(new Map(), NOW)).toEqual({ current: 0, longest: 0 });
    const d = dailySeconds([29, 30, 31].map(day => sess(at(2026, 10, day), 600)).concat([sess(at(2026, 11, 1), 600), sess(at(2026, 11, 20), 600)]));
    expect(streaks(d, NOW)).toEqual({ current: 0, longest: 4 });
  });
});

describe('xp and levels', () => {
  test('xp parts add up', () => {
    const s = snap({
      books: [mkBook({ status: 'finished' }), mkBook()],
      sessions: [sess(NOW, 3600)],
      highlights: [{ id: 'h', bookId: 'b', locator: 'c', text: 't', colour: 'amber', note: null, createdAt: 1 }],
      cards: [{ bookId: 'b', completedAt: 1, favouriteQuote: null, thoughts: '', mood: null, createdAt: 1, updatedAt: 1 }],
    });
    expect(computeXp(s).total).toBe(120 + 100 + 10 + 20);
  });

  test('level thresholds', () => {
    expect([1, 2, 3, 4].map(xpForLevel)).toEqual([0, 100, 300, 600]);
    expect(levelFor(0)).toMatchObject({ level: 1, into: 0, needed: 100, fraction: 0 });
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100).level).toBe(2);
    expect(levelFor(450)).toMatchObject({ level: 3, into: 150, needed: 300 });
  });

  test('tree grows with level', () => {
    expect(treeStage(1).name).toBe('Seed');
    expect(treeStage(4)).toMatchObject({ name: 'Sapling', next: 6 });
    expect(treeStage(40)).toMatchObject({ name: 'Blooming tree', next: null });
  });
});

describe('achievements', () => {
  test('ids are unique and nothing is earned from an empty library', () => {
    expect(new Set(ACHIEVEMENTS.map(a => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(earnedAchievements(snap(), NOW)).toEqual([]);
  });

  test('time-based, session-time and library achievements', () => {
    const s = snap({
      sessions: [sess(at(2026, 12, 1, 1, 30), 7300), sess(at(2026, 12, 2, 6), 3600)],
      shelves: [1, 2, 3].map(i => ({ id: `s${i}`, name: 'x', description: '', sortOrder: i, createdAt: 1 })),
    });
    const e = earnedAchievements(s, NOW);
    expect(e).toEqual(expect.arrayContaining(['first_session', 'hour_1', 'night_owl', 'early_bird', 'marathon', 'shelves_3']));
    expect(e).not.toContain('hour_10');
  });

  test('genre explorer counts distinct finished genres', () => {
    const books = ['Romance', 'Fantasy', 'Mystery', 'Horror', 'Poetry'].map(g => mkBook({ status: 'finished', genres: [g] }));
    expect(earnedAchievements(snap({ books }), NOW)).toEqual(expect.arrayContaining(['explorer', 'finish_5', 'finish_1']));
    expect(earnedAchievements(snap({ books: books.slice(0, 4) }), NOW)).not.toContain('explorer');
  });
});

describe('quests, goals, calendar', () => {
  test('weekly quests only count this week (Monday start)', () => {
    expect(dayKey(weekStart(NOW).getTime())).toBe('2026-12-07');
    const s = snap({ sessions: [sess(at(2026, 12, 6), 7200), sess(at(2026, 12, 8), 3600), sess(at(2026, 12, 9), 1800), sess(at(2026, 12, 12, 8), 600)] });
    const q = weeklyQuests(s, NOW);
    expect(q.find(x => x.id === 'days3')).toMatchObject({ progress: 3, target: 3, done: true });
    expect(q.find(x => x.id === 'mins120')).toMatchObject({ progress: 100, done: false });
  });

  test('goals use finish dates in the current month and year', () => {
    const books = [
      mkBook({ status: 'finished', finishedAt: at(2026, 12, 3) }), mkBook({ status: 'finished', finishedAt: at(2026, 11, 30) }),
      mkBook({ status: 'finished', finishedAt: at(2025, 12, 31) }), mkBook({ status: 'reading' }),
    ];
    expect(goalProgress(books, NOW, 2, 24)).toEqual({ month: { done: 1, goal: 2 }, year: { done: 2, goal: 24 } });
  });

  test('heatmap is 12 weeks x 7 days, marks future days, and bins intensity', () => {
    const d = dailySeconds([sess(at(2026, 12, 12, 8), 5 * 60), sess(at(2026, 12, 11), 45 * 60), sess(at(2026, 12, 10), 90 * 60)]);
    const h = heatmap(d, NOW);
    expect(h).toHaveLength(12);
    expect(h.every(c => c.length === 7)).toBe(true);
    const last = h[11];
    expect(last.map(c => c.key)[0]).toBe('2026-12-07'); // Monday
    expect(last[5]).toMatchObject({ key: '2026-12-12', level: 1, future: false }); // Saturday, 5 min
    expect(last[4].level).toBe(3);
    expect(last[3].level).toBe(4);
    expect(last[6].future).toBe(true); // Sunday 13th
    expect(last[0].level).toBe(0);
  });
});

describe('wrapped, DNA, timeline', () => {
  const b1 = mkBook({ id: 'w1', status: 'finished', finishedAt: at(2026, 12, 2), genres: ['Fantasy'], moods: ['cosy'], rating: 5, title: 'Alpha' });
  const b2 = mkBook({ id: 'w2', status: 'finished', finishedAt: at(2026, 12, 20), genres: ['Fantasy', 'Romance'], moods: ['cosy', 'funny'], rating: 3, title: 'Beta' });
  const b3 = mkBook({ id: 'w3', status: 'finished', finishedAt: at(2026, 3, 5), genres: ['Mystery'], rating: 4, title: 'Gamma' });
  const s = snap({
    books: [b1, b2, b3],
    sessions: [sess(at(2026, 12, 2), 3600, 'w1'), sess(at(2026, 12, 2, 20), 600, 'w1'), sess(at(2026, 12, 9), 1800, 'w2'), sess(at(2026, 3, 5), 900, 'w3')],
    highlights: [{ id: 'h', bookId: 'w1', locator: 'c', text: 't', colour: 'amber', note: null, createdAt: at(2026, 12, 2) }],
  });

  test('monthly wrapped', () => {
    const w = wrapped({ kind: 'month', year: 2026, month: 11 }, s); // December (0-based 11)
    expect(w.label).toBe('December 2026');
    expect(w.books.map(b => b.id)).toEqual(['w1', 'w2']);
    expect(w).toMatchObject({ minutes: 100, daysRead: 2, sessions: 3, longestSessionMin: 60, topGenre: 'Fantasy', topMood: 'cosy', averageRating: 4, highlights: 1 });
    expect(w.topBook?.id).toBe('w1');
    expect(w.busiestWeekday).toBe('Wednesday'); // 2 Dec 2026 is a Wednesday (4200 s)
  });

  test('yearly wrapped and an empty period', () => {
    const y = wrapped({ kind: 'year', year: 2026 }, s);
    expect(y.books).toHaveLength(3);
    expect(y.minutes).toBe(115);
    const none = wrapped({ kind: 'year', year: 2019 }, s);
    expect(none).toMatchObject({ books: [], minutes: 0, topGenre: null, topBook: null, averageRating: null, busiestWeekday: null });
  });

  test('Book DNA needs 3 books, then derives a label and shares from real data', () => {
    expect(bookDna([b1, b2]).enough).toBe(false);
    const dna = bookDna([b1, b2, b3]);
    expect(dna.enough).toBe(true);
    expect(dna.genres[0].name).toBe('Fantasy');
    expect(dna.label).toBe('The Cosy Dreamer');
    expect(dna.genres.reduce((a, g) => a + g.share, 0)).toBeGreaterThanOrEqual(99);
    expect(dna.averageRating).toBe(4);
  });

  test('timeline is chronological and skips books without a finish date', () => {
    const t = timeline([b1, b2, b3, mkBook({ status: 'finished' })]);
    expect(t.map(x => x.book.id)).toEqual(['w3', 'w1', 'w2']);
  });
});
