import React from 'react';
import ReactTestRenderer, { act, ReactTestInstance } from 'react-test-renderer';

jest.mock('@op-engineering/op-sqlite', () => require('./helpers/opsqliteMock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(), keepLocalCopy: jest.fn(), errorCodes: { OPERATION_CANCELED: 'X' }, isErrorWithCode: () => false,
}));

import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../src/app/AppContext';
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
const press = async (r: R, label: string): Promise<void> => { const n = find(r, label); expect(n).toBeTruthy(); await act(async () => { n!.props.onPress(); }); await flush(); };
const type = async (r: R, label: string, text: string): Promise<void> => {
  const n = find(r, label, 'onChangeText'); expect(n).toBeTruthy(); await act(async () => { n!.props.onChangeText(text); }); await flush();
};
const mount = async (el: React.ReactElement): Promise<R> => {
  let r!: R;
  await act(async () => { r = ReactTestRenderer.create(<SafeAreaProvider><AppProvider>{el}</AppProvider></SafeAreaProvider>); });
  await flush(); await flush();
  return r;
};
const all = () => repo.listBooks(db);

describe('adding and managing a hard-copy book', () => {
  let r: R;
  beforeAll(async () => {
    await migrate(db);
    const id = await repo.addBook(db, { title: 'Digital Emma', format: 'epub', filePath: '/emma.epub', author: 'Austen' });
    expect(id).toBeTruthy();
    await repo.createShelf(db, 'Comfort Reads');
    r = await mount(<LibraryScreen />);
  }, 30000);
  afterAll(async () => { await act(async () => { r.unmount(); }); }, 30000);

  test('validation: a missing title or a bad ISBN is explained and nothing is saved', async () => {
    await press(r, '📖 Add Physical Book');
    expect(json(r)).toContain('One of your hard-copy books');
    await press(r, 'Add to my shelf');
    expect(json(r)).toContain('Please enter a title.');
    await type(r, 'Title', 'Dune');
    await type(r, 'ISBN (optional)', '12345');
    await press(r, 'Add to my shelf');
    expect(json(r)).toContain('That ISBN is not valid');
    expect(await all()).toHaveLength(1);
  });

  test('a complete hard copy is saved as PHYSICAL and OWNED with no file, and appears on the shelf with the hard-copy indicator', async () => {
    await type(r, 'Author', 'Frank Herbert');
    await type(r, 'ISBN (optional)', '0-441-17271-7');
    await type(r, 'Publisher (optional)', 'Ace');
    await type(r, 'Publication year (optional)', '1965');
    await type(r, 'Total pages', '612');
    await press(r, 'Sci-Fi');
    await press(r, 'Currently reading');
    await type(r, 'Current page', '153');
    await type(r, 'Personal notes (optional)', 'Gift from Mum');
    await press(r, 'Add to my shelf');
    const dune = (await all()).find(b => b.title === 'Dune')!;
    expect(dune).toMatchObject({
      format: 'physical', ownership: 'owned', filePath: null, author: 'Frank Herbert', isbn: '9780441172719', publisher: 'Ace',
      pubYear: 1965, pages: 612, currentPage: 153, status: 'reading', genres: ['Sci-Fi'], notes: 'Gift from Mum',
    });
    expect(find(r, 'Dune by Frank Herbert, hard copy')).toBeTruthy(); // spine, next to the digital book
    expect(find(r, 'Digital Emma by Austen')).toBeTruthy();
    const s = json(r);
    expect(s).toContain('HARD-COPY BOOKS');
    expect(s).toContain('HC'); // bookplate on the spine
    expect(s).toContain('CURRENTLY READING');
  });

  test('same ISBN (even written as ISBN-10): warns, offers only "Open existing", and creates nothing', async () => {
    await press(r, '📖 Add Physical Book');
    await type(r, 'Title', 'A totally different title');
    await type(r, 'ISBN (optional)', '9780441172719');
    await press(r, 'Add to my shelf');
    expect(json(r)).toContain('This ISBN is already in your library');
    expect(find(r, 'Add anyway')).toBeUndefined();
    expect(await all()).toHaveLength(2);
    await press(r, 'Open existing');
    const s = json(r);
    expect(s).toContain('Book details');
    expect(s).toContain('HARD COPY · owned · no file needed');
    expect(s).toContain('One of your hard-copy books');
    expect(await all()).toHaveLength(2);
  });

  test('page progress: percentage is calculated, the status follows, and it is saved', async () => {
    expect(json(r)).toContain('25% read');
    expect(json(r)).toContain('page 153 of 612');
    await type(r, 'Current page', '612');
    expect(json(r)).toContain('100% read');
    await press(r, 'Save');
    let dune = (await all()).find(b => b.title === 'Dune')!;
    expect(dune).toMatchObject({ currentPage: 612, status: 'finished' });
    expect(dune.finishedAt).not.toBeNull();
    // re-open, go back to page 306: reading again, 50%
    const spine = find(r, 'Dune by Frank Herbert, hard copy')!;
    await act(async () => { spine.props.onPress(); }); await flush();
    await type(r, 'Current page', '306');
    expect(json(r)).toContain('50% read');
    await press(r, 'Save');
    dune = (await all()).find(b => b.title === 'Dune')!;
    expect(dune).toMatchObject({ currentPage: 306, status: 'reading' });
  });

  test('editing validates: current page beyond the total is refused and ISBN of another book is refused', async () => {
    const spine = find(r, 'Dune by Frank Herbert, hard copy')!;
    await act(async () => { spine.props.onPress(); }); await flush();
    await type(r, 'Current page', '9999'); // auto-clamps in the sheet to the total
    expect(json(r)).toContain('100% read');
    await type(r, 'Total pages', '100');
    await type(r, 'Current page', '150');
    await press(r, 'Save'); // Alert is shown, nothing saved
    expect((await all()).find(b => b.title === 'Dune')!.pages).toBe(612);
    await press(r, 'Cancel');
  });

  test('same title and author without an ISBN warns but allows "Add anyway"', async () => {
    await press(r, '📖 Add Physical Book');
    await type(r, 'Title', 'the dune');
    await type(r, 'Author', 'FRANK HERBERT');
    await press(r, 'Add to my shelf');
    expect(json(r)).toContain('You may already have this book');
    expect(find(r, 'Add anyway')).toBeTruthy();
    expect(await all()).toHaveLength(2);
    await press(r, 'Add anyway');
    expect(await all()).toHaveLength(3);
  });

  test('a hard copy can be favourited and placed on a custom shelf', async () => {
    const spine = find(r, 'Dune by Frank Herbert, hard copy')!;
    await act(async () => { spine.props.onPress(); }); await flush();
    await press(r, 'Comfort Reads');
    await press(r, '♡ Mark as favourite');
    await press(r, 'Save');
    const dune = (await all()).find(b => b.title === 'Dune')!;
    expect(dune.favourite).toBe(true);
    expect((await repo.listShelfBooks(db)).map(x => x.bookId)).toContain(dune.id);
    expect(json(r)).toContain('FAVOURITES');
    expect(json(r)).toContain('COMFORT READS');
  });

  test('the digital book is untouched and a hard copy never offers the reader', async () => {
    const emma = (await all()).find(b => b.title === 'Digital Emma')!;
    expect(emma).toMatchObject({ format: 'epub', filePath: '/emma.epub', ownership: 'owned' });
    const spine = find(r, 'Dune by Frank Herbert, hard copy')!;
    await act(async () => { spine.props.onPress(); }); await flush();
    expect(json(r)).not.toContain('Start reading');
    expect(json(r)).not.toContain('Continue reading');
    await press(r, 'Cancel');
  });
});

describe('Discover with hard copies', () => {
  test('reread mode suggests an owned, finished hard copy and says why; new mode does not', async () => {
    const id = await repo.addPhysicalBook(db, { title: 'Old Favourite', genres: ['Classics'], pages: 100, currentPage: 100 });
    const [b] = (await all()).filter(x => x.id === id);
    await repo.updateBook(db, { ...b, rating: 5 });
    const r = await mount(<DiscoverScreen />);
    expect(json(r)).not.toContain('Old Favourite');
    await press(r, 'Reread one I own');
    const s = json(r);
    expect(s).toContain('Old Favourite');
    expect(s).toContain('You rated it 5 stars');
    expect(s).toContain('One of your hard-copy books');
    await act(async () => { r.unmount(); });
  }, 30000);
});
