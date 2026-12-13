import React from 'react';
import ReactTestRenderer, { act, ReactTestInstance } from 'react-test-renderer';

jest.mock('@op-engineering/op-sqlite', () => require('./helpers/opsqliteMock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(), keepLocalCopy: jest.fn(), errorCodes: { OPERATION_CANCELED: 'X' }, isErrorWithCode: () => false,
}));

import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../src/app/AppContext';
import { CoverCreator } from '../src/components/CoverCreator';
import * as repo from '../src/db/repo';
import { migrate } from '../src/db/schema';
import { DiscoverScreen } from '../src/screens/DiscoverScreen';
import { LibraryScreen } from '../src/screens/LibraryScreen';
import { raw } from './helpers/opsqliteMock';

const db = {
  all: async (sql: string, p: any[] = []) => raw.prepare(sql).all(...p),
  run: async (sql: string, p: any[] = []) => { raw.prepare(sql).run(...p); },
};
type R = ReactTestRenderer.ReactTestRenderer;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(r => setTimeout(r, 30)); }); };
const json = (r: R): string => JSON.stringify(r.toJSON());
const find = (r: R, label: string, prop = 'onPress'): ReactTestInstance | undefined =>
  r.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props[prop] === 'function')[0];
const press = async (n: ReactTestInstance | undefined): Promise<void> => { expect(n).toBeTruthy(); await act(async () => { n!.props.onPress(); }); await flush(); };
const type = async (r: R, label: string, text: string): Promise<void> => {
  const n = find(r, label, 'onChangeText'); expect(n).toBeTruthy(); await act(async () => { n!.props.onChangeText(text); }); await flush();
};
const mount = async (el: React.ReactElement): Promise<R> => {
  let r!: R;
  await act(async () => { r = ReactTestRenderer.create(<SafeAreaProvider><AppProvider>{el}</AppProvider></SafeAreaProvider>); });
  await flush(); await flush();
  return r;
};

let shelfId: string;
beforeAll(async () => {
  await migrate(db);
  const mk = async (title: string, patch: object): Promise<void> => {
    const id = await repo.addBook(db, { title, format: 'epub', filePath: `/${title}` });
    const [b] = (await repo.listBooks(db)).filter(x => x.id === id);
    await repo.updateBook(db, { ...b, ...patch } as any);
  };
  await mk('Blue Hours', { genres: ['Romance'], moods: ['heartbreaking'], rating: 5, cover: { palette: 2, pattern: 'plain', symbol: null } });
  await mk('Dragon Court', { genres: ['Fantasy'], moods: ['adventurous'], cover: { palette: 0, pattern: 'bands', symbol: '🐉' } });
  await mk('Quiet Pages', { genres: ['Mystery'], cover: { palette: 4, pattern: 'dots', symbol: null } });
  shelfId = await repo.createShelf(db, 'Rainy');
}, 30000);

describe('Library', () => {
  let r: R;
  beforeAll(async () => { r = await mount(<LibraryScreen />); }, 30000);
  afterAll(async () => { await act(async () => { r.unmount(); }); }, 30000);

  test('all four views render the same books and the choice persists', async () => {
    expect(find(r, 'Blue Hours')).toBeTruthy(); // shelf spines
    await press(find(r, 'List'));
    expect((await repo.getSettings(db)).layout).toBe('list');
    expect(json(r)).toContain('Cover of Blue Hours');
    await press(find(r, 'Covers'));
    expect((await repo.getSettings(db)).layout).toBe('wall');
    expect(json(r)).toContain('Cover of Dragon Court');
    await press(find(r, 'Grid'));
    expect((await repo.getSettings(db)).layout).toBe('grid');
    expect(find(r, 'Quiet Pages')).toBeTruthy();
    await press(find(r, 'Shelves'));
    expect((await repo.getSettings(db)).layout).toBe('shelf');
  });

  test('smart search understands colour plus genre', async () => {
    await type(r, 'Search your library', 'that blue romance book');
    expect(json(r)).toContain('Showing: ');
    expect(json(r)).toContain('blue cover');
    expect(find(r, 'Blue Hours')).toBeTruthy();
    expect(find(r, 'Dragon Court')).toBeUndefined();
    await type(r, 'Search your library', 'dragon');
    expect(find(r, 'Dragon Court')).toBeTruthy();
    expect(find(r, 'Blue Hours')).toBeUndefined();
    await type(r, 'Search your library', 'zzz nothing');
    expect(json(r)).toContain('Nothing matches');
    await type(r, 'Search your library', '');
  });

  test('long-press shows the preview card; shelf chips add and remove the book', async () => {
    await act(async () => { find(r, 'Blue Hours', 'onLongPress')!.props.onLongPress(); }); await flush();
    const s = json(r);
    expect(s).toContain('Add to a shelf:');
    expect(s).toContain('★★★★★');
    await press(find(r, 'Rainy'));
    expect((await repo.listShelfBooks(db)).map(x => x.shelfId)).toEqual([shelfId]);
    await press(find(r, 'Rainy'));
    expect(await repo.listShelfBooks(db)).toHaveLength(0);
    await press(find(r, 'Close'));
    expect(json(r)).not.toContain('Add to a shelf:');
  });
});

describe('Discover free text', () => {
  test('"something that makes me cry" finds the heartbreaking book and says why', async () => {
    const r = await mount(<DiscoverScreen />);
    await type(r, 'For example: something that makes me cry', 'something that makes me cry');
    await press(find(r, 'Find books'));
    const s = json(r);
    expect(s).toContain('Understood: heartbreaking');
    expect(s).toContain('Blue Hours');
    expect(s).toContain('Fits the mood: heartbreaking');
    await type(r, 'For example: something that makes me cry', 'qwerty');
    await press(find(r, 'Find books'));
    expect(json(r)).toContain('could not match that');
    await act(async () => { r.unmount(); });
  }, 30000);
});

describe('Cover designer', () => {
  test('applies the chosen palette, pattern and symbol, or resets to automatic', async () => {
    const onApply = jest.fn();
    const book = { id: 'z', title: 'Test', author: 'A', cover: null };
    const r = await mount(<CoverCreator book={book} visible onClose={() => {}} onApply={onApply} />);
    await press(find(r, 'Teal colour'));
    await press(find(r, 'dots'));
    await press(find(r, '🐉'));
    await press(find(r, 'Use this cover'));
    expect(onApply).toHaveBeenLastCalledWith({ palette: 6, pattern: 'dots', symbol: '🐉' });
    await press(find(r, 'Back to automatic cover'));
    expect(onApply).toHaveBeenLastCalledWith(null);
    await act(async () => { r.unmount(); });
  }, 30000);
});
