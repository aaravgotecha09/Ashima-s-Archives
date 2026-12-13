import type { Book, BookStatus, LengthPref } from './types';
import { colourNameOf } from './cover';

/** Turns plain-English requests into filters. Keyword rules only: offline, deterministic, no AI service. */
export interface Intent {
  moods: string[];
  genres: string[];
  colours: string[];
  status: BookStatus | null;
  favourite: boolean;
  minRating: number | null;
  length: LengthPref | null;
  format: 'physical' | 'digital' | null;
  rest: string[]; // leftover words to match against title, author, tags
  understood: string[]; // human-readable list of what was recognised
}

const MOOD_WORDS: Record<string, string[]> = {
  heartbreaking: ['cry', 'crying', 'sad', 'tearjerker', 'heartbreak', 'heartbreaking', 'emotional', 'tears', 'devastating'],
  comforting: ['cozy', 'cosy', 'comfort', 'comforting', 'comfy', 'warm', 'gentle', 'feelgood', 'wholesome', 'cuddle'],
  adventurous: ['adventure', 'adventurous', 'journey', 'quest', 'epic'],
  thrilling: ['thrill', 'thrilling', 'tense', 'gripping', 'pageturner', 'suspenseful', 'edge'],
  thoughtful: ['think', 'thoughtful', 'deep', 'philosophical', 'reflective', 'profound'],
  dark: ['dark', 'gritty', 'creepy', 'spooky', 'eerie', 'grim'],
  funny: ['funny', 'laugh', 'humor', 'humour', 'hilarious', 'lighthearted', 'witty'],
};
const MOOD_ALSO: Record<string, string> = { comforting: 'cosy' };
const GENRE_WORDS: Record<string, string[]> = {
  Romance: ['romance', 'romantic', 'love'], Fantasy: ['fantasy', 'magic', 'dragons', 'wizards'],
  Mystery: ['mystery', 'detective', 'whodunit'], Thriller: ['thriller', 'suspense'], Fiction: ['fiction', 'novel'],
  'Non-fiction': ['nonfiction', 'non-fiction'], 'Sci-Fi': ['scifi', 'sci-fi', 'space', 'futuristic'],
  Historical: ['historical', 'history'], Horror: ['horror', 'scary'], Classics: ['classic', 'classics'],
  Poetry: ['poetry', 'poems', 'poem'], 'Self-help': ['selfhelp', 'self-help', 'motivational'],
};
const COLOUR_WORDS = ['red', 'green', 'blue', 'gold', 'yellow', 'purple', 'brown', 'teal', 'pink', 'orange', 'grey', 'gray', 'white', 'ivory'];
const COLOUR_ALIAS: Record<string, string> = { yellow: 'gold', gray: 'grey', ivory: 'white' };
const STOP = new Set(['that', 'the', 'a', 'an', 'book', 'books', 'one', 'with', 'i', 'want', 'something', 'to', 'read', 'my', 'me', 'makes', 'make', 'feel', 'about', 'for', 'of', 'in', 'and', 'is', 'it', 'some', 'show', 'find', 'give', 'looking', 'like', 'would', 'want', 'on', 'on', 'shelf', 'have', 'got', 'any', 'be', 'bit', 'really', 'very', 'so', 'which', 'what', 'was', 'were', 'little', 'quite', 'rated']);

export function parseIntent(text: string): Intent {
  const intent: Intent = { moods: [], genres: [], colours: [], status: null, favourite: false, minRating: null, length: null, format: null, rest: [], understood: [] };
  const lower = text.toLowerCase().replace(/hard[ -]?copy|hardback|hardcover|paperback|physical/g, ' physical ').replace(/[^a-z0-9\s'-]/g, ' ');
  const words = lower.split(/\s+/).filter(Boolean);
  const used = new Set<number>();
  const mark = (i: number): void => { used.add(i); };
  const push = <T,>(arr: T[], v: T): void => { if (!arr.includes(v)) arr.push(v); };

  words.forEach((w, i) => {
    for (const [mood, list] of Object.entries(MOOD_WORDS)) if (list.includes(w)) { push(intent.moods, mood); if (MOOD_ALSO[mood]) push(intent.moods, MOOD_ALSO[mood]); mark(i); }
    for (const [genre, list] of Object.entries(GENRE_WORDS)) if (list.includes(w)) { push(intent.genres, genre); mark(i); }
    if (COLOUR_WORDS.includes(w)) { push(intent.colours, COLOUR_ALIAS[w] ?? w); mark(i); }
    if (['favourite', 'favorite', 'favourites', 'favorites', 'fave', 'loved', 'beloved'].includes(w)) { intent.favourite = true; mark(i); }
    if (['unread', 'tbr', 'untouched'].includes(w)) { intent.status = 'tbr'; mark(i); }
    if (['finished', 'completed'].includes(w)) { intent.status = 'finished'; mark(i); }
    if (w === 'reading' || w === 'currently') { intent.status = 'reading'; mark(i); }
    if (w === 'paused') { intent.status = 'paused'; mark(i); }
    if (w === 'physical') { intent.format = 'physical'; mark(i); }
    if (['ebook', 'ebooks', 'epub', 'pdf', 'digital'].includes(w)) { intent.format = 'digital'; mark(i); }
    if (['short', 'quick', 'brief'].includes(w)) { intent.length = 'short'; mark(i); }
    if (['long', 'lengthy', 'chunky'].includes(w)) { intent.length = 'long'; mark(i); }
    if (['best', 'top', 'highest'].includes(w)) { intent.minRating = 4; mark(i); }
    if (w === 'highly' && words[i + 1] === 'rated') { intent.minRating = 4; mark(i); mark(i + 1); }
  });
  if (/to read|to be read/.test(lower)) { intent.status = 'tbr'; }
  if (/already read/.test(lower)) intent.status = 'finished';
  const star = lower.match(/(\d)\s*-?\s*stars?/);
  if (star) { intent.minRating = Math.min(5, Math.max(1, Number(star[1]))); }

  intent.rest = words.filter((w, i) => !used.has(i) && !STOP.has(w) && w.length > 2 && !/^\d+$/.test(w) && w !== 'star' && w !== 'stars');
  intent.understood = [
    ...intent.colours.map(c => `${c} cover`), ...intent.genres, ...intent.moods.filter(m => !Object.values(MOOD_ALSO).includes(m)),
    ...(intent.status ? [{ tbr: 'unread', reading: 'reading now', finished: 'finished', paused: 'paused' }[intent.status]] : []),
    ...(intent.favourite ? ['favourites'] : []), ...(intent.minRating ? [`${intent.minRating}+ stars`] : []),
    ...(intent.length ? [`${intent.length} books`] : []),
    ...(intent.format ? [intent.format === 'physical' ? 'hard-copy books' : 'digital books'] : []),
  ];
  return intent;
}

export const hasStructure = (i: Intent): boolean => i.understood.length > 0;

/** Books that satisfy every recognised filter; leftover words must appear in title, author or tags. */
export function matchIntent(books: Book[], intent: Intent): Book[] {
  return books.filter(b => {
    if (intent.colours.length && !intent.colours.includes(colourNameOf(b))) return false;
    if (intent.genres.length && !intent.genres.some(g => b.genres.includes(g))) return false;
    if (intent.moods.length && !intent.moods.some(m => b.moods.includes(m))) return false;
    if (intent.status && b.status !== intent.status) return false;
    if (intent.format === 'physical' && b.format !== 'physical') return false;
    if (intent.format === 'digital' && b.format === 'physical') return false;
    if (intent.favourite && !b.favourite) return false;
    if (intent.minRating && (b.rating ?? 0) < intent.minRating) return false;
    if (intent.length === 'short' && !(b.pages != null && b.pages < 250)) return false;
    if (intent.length === 'long' && !(b.pages != null && b.pages > 450)) return false;
    if (intent.rest.length) {
      const hay = [b.title, b.author, ...b.tags, ...b.genres].join(' ').toLowerCase();
      if (!intent.rest.every(w => hay.includes(w))) return false;
    }
    return true;
  });
}
