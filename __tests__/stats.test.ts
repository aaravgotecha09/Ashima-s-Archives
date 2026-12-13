import { formatDuration, readingSecondsByBook } from '../src/domain/stats';

test('formatDuration', () => {
  expect(formatDuration(0)).toBe('0 min');
  expect(formatDuration(5)).toBe('1 min');
  expect(formatDuration(90)).toBe('2 min');
  expect(formatDuration(3600)).toBe('1 h');
  expect(formatDuration(3900)).toBe('1 h 5 min');
});

test('readingSecondsByBook sums sessions per book and ignores unlinked ones', () => {
  const s = (bookId: string | null, durationSec: number) => ({ id: String(Math.random()), bookId, startedAt: 0, endedAt: 0, durationSec });
  const m = readingSecondsByBook([s('a', 60), s('a', 30), s('b', 10), s(null, 999)]);
  expect(m.get('a')).toBe(90);
  expect(m.get('b')).toBe(10);
  expect(m.size).toBe(2);
});
