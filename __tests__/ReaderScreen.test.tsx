import React from 'react';
import ReactTestRenderer, { act, ReactTestInstance } from 'react-test-renderer';

jest.mock('@op-engineering/op-sqlite', () => require('./helpers/opsqliteMock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/reader/files', () => ({ readFileBase64: jest.fn(async () => 'QUJDREVGRw==') }));
jest.mock('react-native-webview', () => {
  const R = require('react');
  const { View } = require('react-native');
  const holder: { props: any; injected: string[] } = { props: null, injected: [] };
  const WebView = R.forwardRef((props: any, ref: any) => {
    holder.props = props;
    R.useImperativeHandle(ref, () => ({ injectJavaScript: (s: string) => { holder.injected.push(s); } }));
    return R.createElement(View, { testID: 'webview' });
  });
  return { __esModule: true, default: WebView, holder };
});

import { AppProvider } from '../src/app/AppContext';
import * as repo from '../src/db/repo';
import { migrate } from '../src/db/schema';
import { ReaderScreen } from '../src/screens/ReaderScreen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { raw } from './helpers/opsqliteMock';
import type { Book } from '../src/domain/types';

const holder = (require('react-native-webview') as any).holder as { props: any; injected: string[] };
const db = {
  all: async (sql: string, p: any[] = []) => raw.prepare(sql).all(...p),
  run: async (sql: string, p: any[] = []) => { raw.prepare(sql).run(...p); },
};
const flush = async (): Promise<void> => {
  await act(async () => {
    await new Promise(r => setTimeout(r, 20));
  });
};
const emit = async (m: object): Promise<void> => {
  await act(async () => {
    holder.props.onMessage({ nativeEvent: { data: JSON.stringify(m) } });
  });
  await flush();
};
const decode = (s: string): any => JSON.parse(s.slice('window.__rn('.length, s.lastIndexOf(');true;')));
const json = (r: ReactTestRenderer.ReactTestRenderer): string => JSON.stringify(r.toJSON());
const byLabel = (r: ReactTestRenderer.ReactTestRenderer, label: string): ReactTestInstance =>
  r.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = async (n: ReactTestInstance): Promise<void> => {
  await act(async () => {
    n.props.onPress();
  });
  await flush();
};

let book: Book;
let renderer: ReactTestRenderer.ReactTestRenderer;
const onClose = jest.fn();

beforeAll(async () => {
  await migrate(db);
  const id = await repo.addBook(db, { title: 'Test Book', format: 'epub', filePath: 'file:///x.epub' });
  book = (await repo.listBooks(db))[0];
  expect(book.id).toBe(id);
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <SafeAreaProvider>
        <AppProvider>
          <ReaderScreen book={book} onClose={onClose} />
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

test('opening a to-be-read book marks it as reading', async () => {
  expect((await repo.listBooks(db))[0].status).toBe('reading');
});

test('when the page is ready the file is streamed in chunks, then settings and open are sent', async () => {
  await emit({ type: 'ready' });
  const kinds = holder.injected.map(s => decode(s).type);
  expect(kinds).toEqual(['chunk', 'settings', 'open']);
  expect(json(renderer)).toContain('Large books can take a few seconds');
});

test('rendered shows the reader chrome; relocation saves progress with the chapter name', async () => {
  await emit({ type: 'toc', items: [{ label: 'Chapter One', href: 'c1.xhtml', depth: 0 }, { label: 'Chapter Two', href: 'c2.xhtml', depth: 0 }] });
  await emit({ type: 'rendered' });
  expect(json(renderer)).toContain('Contents');
  await emit({ type: 'relocated', cfi: 'epubcfi(/6/4!/4/2/1:0)', percentage: 0.4, href: 'c2.xhtml', atEnd: false, locationsReady: true });
  const [p] = await repo.listProgress(db);
  expect(p).toMatchObject({ bookId: book.id, locator: 'epubcfi(/6/4!/4/2/1:0)', percentage: 0.4, chapter: 'Chapter Two' });
  expect(json(renderer)).toContain('40%');
});

test('before page locations exist the saved percentage is not reset to 0', async () => {
  await emit({ type: 'relocated', cfi: 'epubcfi(/6/4!/4/2/1:50)', percentage: 0, href: 'c2.xhtml', atEnd: false, locationsReady: false });
  const [p] = await repo.listProgress(db);
  expect(p.percentage).toBe(0.4);
  expect(p.locator).toBe('epubcfi(/6/4!/4/2/1:50)');
});

test('bookmark toggles on and off at the current position', async () => {
  await press(byLabel(renderer, 'Add bookmark'));
  expect(await repo.listBookmarks(db)).toHaveLength(1);
  expect((await repo.listBookmarks(db))[0].locator).toBe('epubcfi(/6/4!/4/2/1:50)');
  await press(byLabel(renderer, 'Remove bookmark'));
  expect(await repo.listBookmarks(db)).toHaveLength(0);
});

test('selecting text and choosing a colour stores a highlight and tells the page to draw it', async () => {
  const before = holder.injected.length;
  await emit({ type: 'selected', cfi: 'epubcfi(/6/4!/4/4,/1:0,/1:9)', text: 'Some text' });
  expect(json(renderer)).toContain('Some text');
  await press(byLabel(renderer, 'Highlight rose'));
  const [h] = await repo.listHighlights(db);
  expect(h).toMatchObject({ bookId: book.id, text: 'Some text', colour: 'rose', note: null });
  const sent = holder.injected.slice(before).map(decode);
  expect(sent.map(x => x.type)).toEqual(['addHighlight', 'clearSelection']);
  expect(sent[0]).toMatchObject({ id: h.id, cfi: 'epubcfi(/6/4!/4/4,/1:0,/1:9)', colour: 'rose' });
});

test('font size and theme changes persist and are sent to the page', async () => {
  await press(byLabel(renderer, 'Reading settings'));
  await press(byLabel(renderer, 'Increase text size'));
  await press(byLabel(renderer, 'dark theme'));
  expect(await repo.getSettings(db)).toMatchObject({ readerFontSize: 110, readerTheme: 'dark' });
  const last = decode(holder.injected[holder.injected.length - 1]);
  expect(last).toEqual({ type: 'settings', theme: 'dark', fontSize: 110, fontFamily: 'serif', lineHeight: 150, margin: 16 });
});

test('font, line spacing, margins and the AMOLED theme persist and are sent to the page', async () => {
  await press(byLabel(renderer, 'Sans font'));
  await press(byLabel(renderer, 'Increase line spacing'));
  await press(byLabel(renderer, 'Increase margins'));
  await press(byLabel(renderer, 'amoled theme'));
  expect(await repo.getSettings(db)).toMatchObject({ readerFont: 'sans', readerLineHeight: 160, readerMargin: 24, readerTheme: 'amoled' });
  expect(decode(holder.injected[holder.injected.length - 1])).toEqual(
    { type: 'settings', theme: 'amoled', fontSize: 110, fontFamily: 'sans', lineHeight: 160, margin: 24 });
  for (let i = 0; i < 12; i++) await press(byLabel(renderer, 'Decrease line spacing')); // clamps at the minimum
  expect((await repo.getSettings(db)).readerLineHeight).toBe(120);
});

test('reaching the end and going back marks the book finished and closes the reader', async () => {
  await emit({ type: 'relocated', cfi: 'epubcfi(/6/8!/4/2/1:0)', percentage: 0.99, href: 'c2.xhtml', atEnd: true, locationsReady: true });
  await press(byLabel(renderer, '‹ Back'));
  expect((await repo.listBooks(db))[0].status).toBe('finished');
  expect(onClose).toHaveBeenCalled();
  const sessions = await repo.listSessions(db);
  expect(sessions).toHaveLength(1);
  expect(sessions[0]).toMatchObject({ bookId: book.id });
  expect(sessions[0].endedAt).not.toBeNull();
});
