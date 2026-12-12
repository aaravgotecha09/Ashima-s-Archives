import React from 'react';
import ReactTestRenderer, { act, ReactTestInstance } from 'react-test-renderer';

jest.mock('@op-engineering/op-sqlite', () => require('./helpers/opsqliteMock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../src/app/AppContext';
import { MemoryCardEditor } from '../src/components/MemoryCardEditor';
import * as repo from '../src/db/repo';
import { migrate } from '../src/db/schema';
import { CabinetScreen } from '../src/screens/CabinetScreen';
import { raw } from './helpers/opsqliteMock';

const db = {
  all: async (sql: string, p: any[] = []) => raw.prepare(sql).all(...p),
  run: async (sql: string, p: any[] = []) => { raw.prepare(sql).run(...p); },
};
const flush = async (): Promise<void> => {
  await act(async () => {
    await new Promise(r => setTimeout(r, 20));
  });
};
const json = (r: ReactTestRenderer.ReactTestRenderer): string => JSON.stringify(r.toJSON());
const byLabel = (r: ReactTestRenderer.ReactTestRenderer, label: string): ReactTestInstance =>
  r.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = async (n: ReactTestInstance | undefined): Promise<void> => {
  expect(n).toBeTruthy();
  await act(async () => {
    n!.props.onPress();
  });
  await flush();
};
const type = async (r: ReactTestRenderer.ReactTestRenderer, label: string, text: string): Promise<void> => {
  const n = r.root.findAll(x => x.props.accessibilityLabel === label && typeof x.props.onChangeText === 'function')[0];
  expect(n).toBeTruthy();
  await act(async () => {
    n.props.onChangeText(text);
  });
  await flush();
};

let renderer: ReactTestRenderer.ReactTestRenderer;
let pid: string;

beforeAll(async () => {
  await migrate(db);
  pid = await repo.addBook(db, { title: 'Pride and Prejudice', format: 'epub', filePath: '/p', author: 'Austen' });
  const other = await repo.addBook(db, { title: 'Emma', format: 'epub', filePath: '/e' });
  for (const id of [pid, other]) {
    const [b] = (await repo.listBooks(db)).filter(x => x.id === id);
    await repo.updateBook(db, { ...b, status: 'finished' });
  }
  await repo.addHighlight(db, pid, 'cfi1', 'It is a truth universally acknowledged', 'amber', 10);
  await repo.addHighlight(db, pid, 'cfi2', 'Darcy says something proud', 'rose', 20);
  const s = await repo.startSession(db, pid, 1_000_000);
  await repo.touchSession(db, s, 1_000_000 + 3_700_000); // 3700 s
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <SafeAreaProvider>
        <AppProvider>
          <CabinetScreen />
          <MemoryCardEditor />
        </AppProvider>
      </SafeAreaProvider>
    );
  });
  await flush();
}, 30000);

afterAll(async () => {
  await act(async () => {
    if (renderer) {
      renderer.unmount();
    }
  });
  await flush();
  jest.clearAllTimers();
}, 30000);

test('finished books without a card are listed; empty-state hidden', () => {
  const s = json(renderer);
  expect(s).toContain('Finished books waiting for a card');
  expect(s).toContain('Cards (0)');
  expect(s).toContain('Quote Vault (2)');
});

test('creating a card saves mood, quote, thoughts and rating, and shows reading time', async () => {
  const create = renderer.root.findAll(n => n.props.accessibilityLabel === 'Create card' && typeof n.props.onPress === 'function');
  expect(create.length).toBe(2);
  // open the card for Pride and Prejudice (the pending list follows library order, so pick by pressing then checking the editor title)
  await press(create[0]);
  if (!json(renderer).includes('Pride and Prejudice</') && !JSON.stringify(renderer.toJSON()).includes('"Pride and Prejudice"')) {
    await press(byLabel(renderer, 'Not now'));
    await press(create[1]);
  }
  expect(json(renderer)).toContain('You finished a book');
  expect(json(renderer)).toContain('1 h 2 min'); // 3700 s of reading time
  await press(byLabel(renderer, 'cosy'));
  await press(byLabel(renderer, '4 stars'));
  await press(byLabel(renderer, 'It is a truth universally acknowledged'));
  await type(renderer, 'Your thoughts', '  Witty and warm.  ');
  await press(byLabel(renderer, 'Save card'));

  const [card] = await repo.listMemoryCards(db);
  expect(card).toMatchObject({ bookId: pid, mood: 'cosy', favouriteQuote: 'It is a truth universally acknowledged', thoughts: 'Witty and warm.' });
  expect((await repo.listBooks(db)).find(b => b.id === pid)?.rating).toBe(4);
  const s = json(renderer);
  expect(s).toContain('Cards (1)');
  expect(s).toContain('felt cosy');
  expect(s).toContain('1 h 2 min');
  expect(s).toContain(' reading');
});

test('Quote Vault lists highlights and search narrows them', async () => {
  await press(byLabel(renderer, 'Quote Vault (2)'));
  let s = json(renderer);
  expect(s).toContain('Darcy says something proud');
  expect(s).toContain('It is a truth universally acknowledged');
  await type(renderer, 'Search quotes', 'darcy');
  s = json(renderer);
  expect(s).toContain('Darcy says something proud');
  expect(s).not.toContain('It is a truth universally acknowledged');
});
