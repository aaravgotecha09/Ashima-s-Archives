import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as repo from '../db/repo';
import { openDatabase } from '../db/database';
import type { SqlExecutor } from '../db/types';
import {
  AppSettings, Book, Bookmark, DEFAULT_PROFILE, DEFAULT_SETTINGS, Feedback, Highlight, JournalEntry, MemoryCard, Progress,
  ReadingSession, Shelf, ShelfBook, TasteProfile,
} from '../domain/types';
import { earnedAchievements } from '../gamification/engine';
import { THEMES, type Theme } from '../theme/themes';

interface Store {
  db: SqlExecutor;
  books: Book[];
  shelves: Shelf[];
  shelfBooks: ShelfBook[];
  journal: JournalEntry[];
  profile: TasteProfile;
  feedback: Feedback[];
  settings: AppSettings;
  progress: Progress[];
  bookmarks: Bookmark[];
  highlights: Highlight[];
  sessions: ReadingSession[];
  memoryCards: MemoryCard[];
  achievements: { id: string; unlockedAt: number }[];
  theme: Theme;
  reload: () => Promise<void>;
  reading: Book | null;
  openReader: (b: Book) => void;
  closeReader: () => void;
  cardFor: string | null;
  openCard: (bookId: string) => void;
  closeCard: () => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
}

type Phase = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; db: SqlExecutor };

export function AppProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [data, setData] = useState({
    books: [] as Book[], shelves: [] as Shelf[], shelfBooks: [] as ShelfBook[], journal: [] as JournalEntry[],
    profile: DEFAULT_PROFILE, feedback: [] as Feedback[], settings: DEFAULT_SETTINGS,
    progress: [] as Progress[], bookmarks: [] as Bookmark[], highlights: [] as Highlight[],
    sessions: [] as ReadingSession[], memoryCards: [] as MemoryCard[],
    achievements: [] as { id: string; unlockedAt: number }[],
  });
  const [cardFor, setCardFor] = useState<string | null>(null);
  const [reading, setReading] = useState<Book | null>(null);

  const load = useCallback(async (db: SqlExecutor) => {
    const [books, shelves, shelfBooks, journal, profile, feedback, settings, progress, bookmarks, highlights, sessions, memoryCards, achievements] =
      await Promise.all([
        repo.listBooks(db), repo.listShelves(db), repo.listShelfBooks(db), repo.listJournal(db),
        repo.getProfile(db), repo.listFeedback(db), repo.getSettings(db),
        repo.listProgress(db), repo.listBookmarks(db), repo.listHighlights(db),
        repo.listSessions(db), repo.listMemoryCards(db), repo.listAchievements(db),
      ]);
    setData({ books, shelves, shelfBooks, journal, profile, feedback, settings, progress, bookmarks, highlights, sessions, memoryCards, achievements });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const db = await openDatabase();
        await load(db);
        setPhase({ kind: 'ready', db });
      } catch (e) {
        setPhase({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
  }, [load]);

  const db = phase.kind === 'ready' ? phase.db : null;

  // Persist newly earned achievements (so each keeps its unlock date), then reload once.
  useEffect(() => {
    if (!db) return;
    const earned = earnedAchievements({
      books: data.books, sessions: data.sessions, highlights: data.highlights, journal: data.journal,
      cards: data.memoryCards, shelves: data.shelves,
    }, Date.now());
    const have = new Set(data.achievements.map(a => a.id));
    const missing = earned.filter(id => !have.has(id));
    if (missing.length) repo.unlockAchievements(db, missing).then(() => load(db)).catch(() => {});
  }, [db, data, load]);
  const reload = useCallback(async () => { if (db) await load(db); }, [db, load]);
  const theme = THEMES[data.settings.theme];

  const value = useMemo<Store | null>(
    () => (db ? {
      db, ...data, theme, reload, reading,
      openReader: (b: Book) => setReading(b), closeReader: () => setReading(null),
      cardFor, openCard: (id: string) => setCardFor(id), closeCard: () => setCardFor(null),
    } : null), [db, data, theme, reload, reading, cardFor]);

  if (phase.kind === 'error') return <ErrorView message={phase.message} />;
  if (!value) return <></>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

import { Text, View } from 'react-native';
function ErrorView({ message }: { message: string }): React.JSX.Element {
  return (
    <View style={{ flex: 1, backgroundColor: '#1c120b', padding: 24, justifyContent: 'center' }}>
      <Text style={{ color: '#f3e6d2', fontSize: 20, marginBottom: 12 }}>The library could not open its database.</Text>
      <Text style={{ color: '#b8a285' }}>{message}</Text>
    </View>
  );
}
