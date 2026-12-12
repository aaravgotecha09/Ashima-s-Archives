import React from 'react';
import ReactTestRenderer, { act, ReactTestInstance } from 'react-test-renderer';

jest.mock('@op-engineering/op-sqlite', () => require('./helpers/opsqliteMock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../src/app/AppContext';
import * as repo from '../src/db/repo';
import { migrate } from '../src/db/schema';
import { YouScreen } from '../src/screens/YouScreen';
import { raw } from './helpers/opsqliteMock';

const db = {
  all: async (sql: string, p: any[] = []) => raw.prepare(sql).all(...p),
  run: async (sql: string, p: any[] = []) => { raw.prepare(sql).run(...p); },
};
const flush = async (): Promise<void> => { await act(async () => { await new Promise(r => setTimeout(r, 30)); }); };
const json = (r: ReactTestRenderer.ReactTestRenderer): string => JSON.stringify(r.toJSON());
const byLabel = (r: ReactTestRenderer.ReactTestRenderer, label: string): ReactTestInstance =>
  r.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = async (n: ReactTestInstance | undefined): Promise<void> => { expect(n).toBeTruthy(); await act(async () => { n!.props.onPress(); }); await flush(); };

let renderer: ReactTestRenderer.ReactTestRenderer;

beforeAll(async () => {
  await migrate(db);
  const day = 86400000;
  const base = new Date(); base.setHours(10, 0, 0, 0);
  const genres = [['Fantasy'], ['Fantasy', 'Romance'], ['Mystery']];
  for (let i = 0; i < 3; i++) {
    const id = await repo.addBook(db, { title: `Book ${i + 1}`, format: 'epub', filePath: `/b${i}` });
    const [b] = (await repo.listBooks(db)).filter(x => x.id === id);
    await repo.updateBook(db, { ...b, status: 'finished', rating: 5 - i, genres: genres[i], moods: ['cosy'] });
    const sid = await repo.startSession(db, id, base.getTime() - i * day);
    await repo.touchSession(db, sid, base.getTime() - i * day + 600_000);
  }
  await act(async () => {
    renderer = ReactTestRenderer.create(<SafeAreaProvider><AppProvider><YouScreen /></AppProvider></SafeAreaProvider>);
  });
  await flush(); await flush();
}, 30000);
afterAll(async () => { await act(async () => { if (renderer) renderer.unmount(); }); }, 30000);

test('Progress shows level, tree, streak, quests and calendar from real data', () => {
  const s = json(renderer);
  expect(s).toContain('Level');
  expect(s).toContain('3-day streak');
  expect(s).toContain('Quests this week');
  expect(s).toContain('Read on 3 different days');
  expect(s).toContain('Reading calendar for the last 12 weeks');
  expect(s).toContain('Reading timeline');
});

test('earned achievements are persisted once with their unlock date', async () => {
  const ids = (await repo.listAchievements(db)).map(a => a.id);
  expect(ids).toEqual(expect.arrayContaining(['first_session', 'finish_1', 'streak_3']));
  expect(ids).not.toContain('finish_5');
  expect(new Set(ids).size).toBe(ids.length);
  expect(json(renderer)).toContain('First Page, unlocked');
});

test('changing the monthly goal persists and updates the screen', async () => {
  expect(json(renderer)).toContain('Goal: 2');
  const plus = renderer.root.findAll(n => n.props.accessibilityLabel === '＋' && typeof n.props.onPress === 'function')[0];
  await press(plus);
  expect((await repo.getSettings(db)).monthlyGoal).toBe(3);
  expect(json(renderer)).toContain('Goal: 3');
});

test('Wrapped, Book DNA and Taste segments render real content', async () => {
  await press(byLabel(renderer, 'Wrapped'));
  let s = json(renderer);
  expect(s).toContain('Reading Wrapped');
  expect(s).toContain('Books finished');
  await press(byLabel(renderer, 'Book DNA'));
  s = json(renderer);
  expect(s).toContain('YOUR READING PERSONALITY');
  expect(s).toContain('The Cosy Dreamer');
  await press(byLabel(renderer, 'Taste & settings'));
  expect(json(renderer)).toContain('Your taste');
});

test('the welcome name can be changed and persists', async () => {
  const field = renderer.root.findAll(n => n.props.accessibilityLabel === 'Your name (shown on the opening screen)' && typeof n.props.onChangeText === 'function')[0];
  await act(async () => { field.props.onChangeText('Ashi'); });
  await press(byLabel(renderer, 'Save name'));
  expect((await repo.getSettings(db)).userName).toBe('Ashi');
});
