import { recommend, similarTo, surpriseMe } from '../src/recommender/engine';
import { mkBook, profile } from './helpers/fixtures';

const ids = (r: { items: { book: { id: string } }[] }) => r.items.map(i => i.book.id);

describe('recommend', () => {
  test('cold start is flagged and gives no fake personalised reasons', () => {
    const books = [mkBook({ id: 'a' }), mkBook({ id: 'b' })];
    const r = recommend(books, profile(), []);
    expect(r.coldStart).toBe(true);
    expect(r.items).toHaveLength(2);
    expect(r.items[0].reasons[0]).toMatch(/personalise/);
  });

  test('favourite genre ranks first and the reason names it', () => {
    const books = [
      mkBook({ id: 'rom', genres: ['Romance'] }),
      mkBook({ id: 'fan', genres: ['Fantasy'] }),
    ];
    const r = recommend(books, profile({ favouriteGenres: ['Fantasy'] }), []);
    expect(ids(r)[0]).toBe('fan');
    expect(r.items[0].reasons.join()).toContain('Fantasy');
    expect(r.coldStart).toBe(false);
  });

  test('avoided genre is pushed to the bottom', () => {
    const books = [
      mkBook({ id: 'h', genres: ['Horror'] }),
      mkBook({ id: 'f', genres: ['Fiction'] }),
    ];
    const r = recommend(books, profile({ favouriteGenres: ['Fiction'], avoidGenres: ['Horror'] }), []);
    expect(ids(r)).toEqual(['f', 'h']);
    expect(r.items[1].score).toBeLessThan(0);
  });

  test('mood query boosts matching books', () => {
    const books = [
      mkBook({ id: 'dark', moods: ['dark'] }),
      mkBook({ id: 'cosy', moods: ['cosy'] }),
    ];
    const r = recommend(books, profile(), [], { mood: 'cosy' });
    expect(ids(r)[0]).toBe('cosy');
    expect(r.items[0].reasons.join()).toContain('cosy');
  });

  test('finished and currently-reading books are not recommended', () => {
    const books = [
      mkBook({ id: 'fin', status: 'finished', genres: ['Fantasy'] }),
      mkBook({ id: 'rd', status: 'reading', genres: ['Fantasy'] }),
      mkBook({ id: 'new', genres: ['Fantasy'] }),
    ];
    expect(ids(recommend(books, profile({ favouriteGenres: ['Fantasy'] }), []))).toEqual(['new']);
    expect(ids(recommend(books, profile({ favouriteGenres: ['Fantasy'] }), [], { includeFinished: true })))
      .toContain('fin');
  });

  test('learns from ratings: a 5-star author lifts their other books', () => {
    const books = [
      mkBook({ id: 'read', status: 'finished', rating: 5, author: 'Le Guin', genres: ['Sci-Fi'] }),
      mkBook({ id: 'lg', author: 'Le Guin', genres: ['Sci-Fi'] }),
      mkBook({ id: 'other', author: 'Someone', genres: ['Mystery'] }),
    ];
    const r = recommend(books, profile(), []);
    expect(ids(r)[0]).toBe('lg');
    expect(r.items[0].reasons.join()).toContain('Le Guin');
  });

  test('learns from low ratings: a 1-star genre is demoted', () => {
    const books = [
      mkBook({ id: 'bad', status: 'finished', rating: 1, genres: ['Horror'] }),
      mkBook({ id: 'good', status: 'finished', rating: 5, genres: ['Fantasy'] }),
      mkBook({ id: 'h2', genres: ['Horror'] }),
      mkBook({ id: 'f2', genres: ['Fantasy'] }),
    ];
    expect(ids(recommend(books, profile(), []))).toEqual(['f2', 'h2']);
  });

  test('not_for_me and hide remove the book; like boosts similar books', () => {
    const books = [
      mkBook({ id: 'a', genres: ['Fantasy'] }),
      mkBook({ id: 'b', genres: ['Fantasy'] }),
      mkBook({ id: 'c', genres: ['Mystery'] }),
    ];
    const fb = (bookId: string, action: any) => ({ bookId, action, reason: null, createdAt: 1 });
    expect(ids(recommend(books, profile(), [fb('a', 'not_for_me')]))).not.toContain('a');
    expect(ids(recommend(books, profile(), [fb('a', 'hide')]))).not.toContain('a');
    expect(ids(recommend(books, profile(), [fb('a', 'already_read')]))).not.toContain('a');
    const liked = recommend(books, profile(), [fb('a', 'like')]);
    expect(ids(liked)[0]).toBe('b'); // same genre as the liked 'a'
  });

  test('length preference prefers matching page counts', () => {
    const books = [
      mkBook({ id: 'long', pages: 800 }),
      mkBook({ id: 'short', pages: 180 }),
    ];
    expect(ids(recommend(books, profile({ lengthPref: 'short' }), []))[0]).toBe('short');
  });

  test('diversity: does not stack one genre when alternatives are close', () => {
    const books = [
      mkBook({ id: 'f1', genres: ['Fantasy'], author: 'A1' }),
      mkBook({ id: 'f2', genres: ['Fantasy'], author: 'A2' }),
      mkBook({ id: 'f3', genres: ['Fantasy'], author: 'A3' }),
      mkBook({ id: 'm1', genres: ['Mystery'], author: 'B1' }),
    ];
    const p = profile({ favouriteGenres: ['Fantasy', 'Mystery'] });
    const top2 = ids(recommend(books, p, [], { limit: 2 }));
    expect(top2).toContain('m1');
  });

  test('limit is respected and result is deterministic', () => {
    const books = Array.from({ length: 20 }, (_, i) => mkBook({ id: `x${i}`, genres: ['Fiction'] }));
    const p = profile({ favouriteGenres: ['Fiction'] });
    expect(recommend(books, p, [], { limit: 5 }).items).toHaveLength(5);
    expect(ids(recommend(books, p, []))).toEqual(ids(recommend(books, p, [])));
  });

  test('empty library returns nothing', () => {
    expect(recommend([], profile(), []).items).toEqual([]);
  });
});

describe('similarTo / surpriseMe', () => {
  test('similarTo ranks shared genre + mood highest and excludes the seed', () => {
    const seed = mkBook({ id: 's', genres: ['Fantasy'], moods: ['cosy'] });
    const books = [
      seed,
      mkBook({ id: 'near', genres: ['Fantasy'], moods: ['cosy'] }),
      mkBook({ id: 'far', genres: ['Horror'], moods: ['dark'] }),
    ];
    const r = similarTo(seed, books);
    expect(r.map(x => x.book.id)).toEqual(['near']);
    expect(r[0].reasons.join()).toContain('Same genre');
  });

  test('surpriseMe only returns unread, non-avoided, non-hidden books', () => {
    const books = [
      mkBook({ id: 'fin', status: 'finished' }),
      mkBook({ id: 'hor', genres: ['Horror'] }),
      mkBook({ id: 'hid' }),
      mkBook({ id: 'ok' }),
    ];
    const fb = [{ bookId: 'hid', action: 'hide' as const, reason: null, createdAt: 1 }];
    for (let i = 0; i < 20; i++) {
      const r = surpriseMe(books, profile({ avoidGenres: ['Horror'] }), fb, () => i / 20);
      expect(r?.book.id).toBe('ok');
    }
    expect(surpriseMe([mkBook({ status: 'finished' })], profile(), [])).toBeNull();
  });
});
