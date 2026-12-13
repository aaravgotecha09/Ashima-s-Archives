import { COVER_PALETTES, colourNameOf, defaultCover, effectiveCover, parseCover, spineColourOf } from '../src/domain/cover';
import { hasStructure, matchIntent, parseIntent } from '../src/domain/intent';
import { journalPrompts } from '../src/domain/prompts';
import { LIGHTING, shelfPalette, WOODS } from '../src/theme/shelfStyle';
import { THEMES } from '../src/theme/themes';
import { mkBook } from './helpers/fixtures';

describe('covers', () => {
  test('automatic cover is stable per book and valid', () => {
    expect(defaultCover('abc')).toEqual(defaultCover('abc'));
    const c = defaultCover('xyz');
    expect(c.palette).toBeGreaterThanOrEqual(0);
    expect(c.palette).toBeLessThan(COVER_PALETTES.length);
  });

  test('parseCover accepts only valid designs', () => {
    expect(parseCover(JSON.stringify({ palette: 2, pattern: 'dots', symbol: '🌙' }))).toEqual({ palette: 2, pattern: 'dots', symbol: '🌙' });
    expect(parseCover(JSON.stringify({ palette: 2, pattern: 'dots', symbol: '💩' }))?.symbol).toBeNull();
    expect(parseCover(JSON.stringify({ palette: 99, pattern: 'dots' }))).toBeNull();
    expect(parseCover(JSON.stringify({ palette: 1, pattern: 'swirl' }))).toBeNull();
    expect(parseCover('nope')).toBeNull();
    expect(parseCover(null)).toBeNull();
  });

  test('the spine colour comes from the cover, so they always match', () => {
    const b = mkBook({ id: 'k', cover: { palette: 2, pattern: 'plain', symbol: null } });
    expect(spineColourOf(b)).toBe(COVER_PALETTES[2].bg);
    expect(colourNameOf(b)).toBe('blue');
    expect(effectiveCover(mkBook({ id: 'k' }))).toEqual(defaultCover('k'));
  });
});

describe('smart search intent', () => {
  const blueRomance = mkBook({ id: 'br', title: 'Blue Hours', genres: ['Romance'], moods: ['heartbreaking'], cover: { palette: 2, pattern: 'plain', symbol: null }, rating: 5, favourite: true, pages: 200 });
  const redFantasy = mkBook({ id: 'rf', title: 'Dragon Court', author: 'Naomi', genres: ['Fantasy'], moods: ['adventurous'], cover: { palette: 0, pattern: 'plain', symbol: null }, pages: 700, status: 'finished' });
  const books = [blueRomance, redFantasy];

  test('"that blue romance book" finds the blue Romance cover', () => {
    const i = parseIntent('that blue romance book');
    expect(i).toMatchObject({ colours: ['blue'], genres: ['Romance'] });
    expect(i.rest).toEqual([]);
    expect(matchIntent(books, i).map(b => b.id)).toEqual(['br']);
  });

  test('moods from natural phrases', () => {
    expect(parseIntent('I want something that makes me cry').moods).toEqual(['heartbreaking']);
    expect(parseIntent('something cozy').moods).toEqual(expect.arrayContaining(['comforting', 'cosy']));
    expect(parseIntent('make me laugh').moods).toEqual(['funny']);
  });

  test('status, favourite, rating, length', () => {
    expect(parseIntent('my favourite unread books')).toMatchObject({ favourite: true, status: 'tbr' });
    expect(parseIntent('finished fantasy').status).toBe('finished');
    expect(parseIntent('best 5 star books').minRating).toBe(5);
    expect(parseIntent('a long fantasy').length).toBe('long');
    expect(matchIntent(books, parseIntent('long fantasy')).map(b => b.id)).toEqual(['rf']);
    expect(matchIntent(books, parseIntent('short romance')).map(b => b.id)).toEqual(['br']);
    expect(matchIntent(books, parseIntent('highly rated')).map(b => b.id)).toEqual(['br']);
  });

  test('leftover words match title or author; plain text is not structure', () => {
    const i = parseIntent('naomi');
    expect(hasStructure(i)).toBe(false);
    expect(i.rest).toEqual(['naomi']);
    const j = parseIntent('red dragon');
    expect(matchIntent(books, j).map(b => b.id)).toEqual(['rf']);
    expect(matchIntent(books, parseIntent('green dragon'))).toEqual([]);
    expect(hasStructure(parseIntent(''))).toBe(false);
  });
});

test('journal prompts are deterministic, at most 3, and use the book and mood', () => {
  const b = mkBook({ title: 'Emma', status: 'finished' });
  const a = journalPrompts({ book: b, mood: 'funny', seed: 3 });
  expect(a).toEqual(journalPrompts({ book: b, mood: 'funny', seed: 3 }));
  expect(a.length).toBeLessThanOrEqual(3);
  expect(a.join(' ')).toContain('Emma');
  expect(journalPrompts({ seed: 0 })).toHaveLength(1);
  expect(journalPrompts({ mood: 'funny' }).join(' ')).toContain('laugh');
});

test('shelf palette: auto follows the theme, a chosen wood replaces it, lighting sets glow', () => {
  const t = THEMES.walnut;
  expect(shelfPalette(t, { woodType: 'auto', wallpaper: 'plain', lighting: 'warm' })).toMatchObject({ wood: t.wood, glow: LIGHTING.warm.glow });
  const p = shelfPalette(t, { woodType: 'pine', wallpaper: 'dots', lighting: 'dim' });
  expect(p).toMatchObject({ wood: WOODS.pine.wood, wallpaper: 'dots', glowStrength: 0.45 });
});
