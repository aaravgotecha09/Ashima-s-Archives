import { useMemo } from 'react';
import { computeXp, dailySeconds, levelFor, streaks, treeStage, type Snapshot } from '../gamification/engine';
import { useStore } from './AppContext';

/** Everything the progress UI needs, derived from the store. */
export function useStats(): {
  snapshot: Snapshot; now: number; xp: ReturnType<typeof computeXp>; level: ReturnType<typeof levelFor>;
  streak: { current: number; longest: number }; tree: ReturnType<typeof treeStage>; daily: Map<string, number>;
} {
  const { books, sessions, highlights, journal, memoryCards, shelves } = useStore();
  return useMemo(() => {
    const now = Date.now();
    const snapshot: Snapshot = { books, sessions, highlights, journal, cards: memoryCards, shelves };
    const xp = computeXp(snapshot);
    const level = levelFor(xp.total);
    const daily = dailySeconds(sessions);
    return { snapshot, now, xp, level, streak: streaks(daily, now), tree: treeStage(level.level), daily };
  }, [books, sessions, highlights, journal, memoryCards, shelves]);
}
