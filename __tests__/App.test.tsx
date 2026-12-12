import React from 'react';
import { Alert } from 'react-native';
import ReactTestRenderer, { act, ReactTestInstance } from 'react-test-renderer';

jest.mock('@op-engineering/op-sqlite', () => require('./helpers/opsqliteMock'));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(), keepLocalCopy: jest.fn(),
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' }, isErrorWithCode: () => false,
}));
jest.mock('react-native-webview', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: R.forwardRef(() => R.createElement(View)) };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

import { pick, keepLocalCopy } from '@react-native-documents/picker';
import App from '../App';
import * as repo from '../src/db/repo';
import { migrate } from '../src/db/schema';
import { raw } from './helpers/opsqliteMock';

const db = {
  all: async (sql: string, p: any[] = []) => raw.prepare(sql).all(...p),
  run: async (sql: string, p: any[] = []) => { raw.prepare(sql).run(...p); },
};

const flush = async (): Promise<void> => { await act(async () => { await new Promise(r => setTimeout(r, 20)); }); };
const texts = (r: ReactTestRenderer.ReactTestRenderer): string =>
  JSON.stringify(r.toJSON());
const byLabel = (r: ReactTestRenderer.ReactTestRenderer, label: string): ReactTestInstance =>
  r.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = async (n: ReactTestInstance): Promise<void> => { await act(async () => { n.props.onPress(); }); await flush(); };

let renderer: ReactTestRenderer.ReactTestRenderer;

beforeAll(async () => {
  await migrate(db);
  const a = await repo.addBook(db, { title: 'The Hobbit', format: 'epub', filePath: '/h', author: 'Tolkien' });
  const b = await repo.addBook(db, { title: 'Dune', format: 'epub', filePath: '/d', author: 'Herbert' });
  const [hobbit] = (await repo.listBooks(db)).filter(x => x.id === a);
  await repo.updateBook(db, { ...hobbit, genres: ['Fantasy'], status: 'reading', favourite: true });
  const [dune] = (await repo.listBooks(db)).filter(x => x.id === b);
  await repo.updateBook(db, { ...dune, genres: ['Sci-Fi'], moods: ['thoughtful'] });
  await repo.createShelf(db, 'Rainy days');
  await act(async () => { renderer = ReactTestRenderer.create(<App />); });
  await flush();
}, 30000);

test('Library renders seeded shelves and spines', () => {
  const s = texts(renderer);
  expect(s).toContain("Ashima's Archive");
  expect(s).toContain('CURRENTLY READING');
  expect(s).toContain('FAVOURITES');
  expect(s).toContain('TO BE READ');
  expect(s).toContain('RAINY DAYS');
  expect(byLabel(renderer, 'The Hobbit by Tolkien')).toBeTruthy();
  expect(byLabel(renderer, 'Dune by Herbert')).toBeTruthy();
});

test('search filters shelves', async () => {
  const input = renderer.root.findAll(n => n.props.accessibilityLabel === 'Search your library' && n.props.onChangeText)[0];
  await act(async () => { input.props.onChangeText('herbert'); });
  expect(byLabel(renderer, 'Dune by Herbert')).toBeTruthy();
  expect(byLabel(renderer, 'The Hobbit by Tolkien')).toBeUndefined();
  await act(async () => { input.props.onChangeText(''); });
});

test('import flow copies the file and adds a book; unsupported files are skipped', async () => {
  (pick as jest.Mock).mockResolvedValue([
    { uri: 'content://x/1', name: 'Pride_and_Prejudice.epub' },
    { uri: 'content://x/2', name: 'notes.docx' },
  ]);
  (keepLocalCopy as jest.Mock).mockResolvedValue([{ status: 'success', sourceUri: 'content://x/1', localUri: 'file:///data/1.epub' }]);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await press(byLabel(renderer, '＋ Import EPUB / PDF'));
  const books = await repo.listBooks(db);
  expect(books.map(b => b.title)).toContain('Pride and Prejudice');
  expect(books.find(b => b.title === 'Pride and Prejudice')?.filePath).toBe('file:///data/1.epub');
  expect(alert).toHaveBeenCalled();
  expect(String(alert.mock.calls[0][1])).toContain('Skipped 1');
  alert.mockRestore();
});

test('all tabs render without crashing and Discover gives real reasons', async () => {
  await press(byLabel(renderer, 'Discover'));
  let s = texts(renderer);
  expect(s).toContain('Made for your bookshelf');
  await press(byLabel(renderer, 'thoughtful'));
  s = texts(renderer);
  expect(s).toContain('Fits the mood: thoughtful');
  await press(byLabel(renderer, 'Journal'));
  expect(texts(renderer)).toContain('Reading journal');
  await press(byLabel(renderer, 'You'));
  expect(texts(renderer)).toContain('Level');
  await press(byLabel(renderer, 'Taste & settings'));
  s = texts(renderer);
  expect(s).toContain('Your taste');
  expect(s).toContain('Reduce motion');
});

test('profile changes persist to the database', async () => {
  await press(byLabel(renderer, 'Fantasy'));
  expect((await repo.getProfile(db)).favouriteGenres).toContain('Fantasy');
  await press(byLabel(renderer, 'Midnight Archive'));
  expect((await repo.getSettings(db)).theme).toBe('midnight');
});

afterAll(async () => {
  await act(async () => { if (renderer) renderer.unmount(); });
}, 30000);
