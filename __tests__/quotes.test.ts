import { filterQuotes } from '../src/domain/quotes';
import { mkBook } from './helpers/fixtures';
import type { Highlight } from '../src/domain/types';

const hl = (id: string, bookId: string, text: string, createdAt: number, note: string | null = null): Highlight =>
  ({ id, bookId, locator: 'c', text, colour: 'amber', note, createdAt });

test('Quote Vault searches text, notes, titles and authors, newest first', () => {
  const books = [mkBook({ id: 'a', title: 'Emma', author: 'Austen' }), mkBook({ id: 'b', title: 'Dune', author: 'Herbert' })];
  const hs = [hl('1', 'a', 'Vanity working on a weak head', 10), hl('2', 'b', 'Fear is the mind-killer', 20, 'my mantra'), hl('3', 'zz', 'orphan quote', 5)];
  expect(filterQuotes(hs, books, '').map(v => v.highlight.id)).toEqual(['2', '1', '3']);
  expect(filterQuotes(hs, books, 'MANTRA').map(v => v.highlight.id)).toEqual(['2']);
  expect(filterQuotes(hs, books, 'austen').map(v => v.highlight.id)).toEqual(['1']);
  expect(filterQuotes(hs, books, 'dune').map(v => v.highlight.id)).toEqual(['2']);
  expect(filterQuotes(hs, books, 'nothing')).toEqual([]);
  expect(filterQuotes(hs, books, '')[2].bookTitle).toBe('Unknown book');
});
