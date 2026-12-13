import type { ReadingSession } from './types';

export function readingSecondsByBook(sessions: ReadingSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) if (s.bookId) m.set(s.bookId, (m.get(s.bookId) ?? 0) + s.durationSec);
  return m;
}

/** 0 -> "0 min", 90 -> "2 min" (rounded up so a started session never shows 0), 3900 -> "1 h 5 min". */
export function formatDuration(sec: number): string {
  if (sec <= 0) return '0 min';
  const mins = Math.max(1, Math.round(sec / 60));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const r = mins % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
