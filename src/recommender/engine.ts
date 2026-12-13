import type { Book, Feedback, LengthPref, TasteProfile } from '../domain/types';

/**
 * Offline recommendation engine. Pure functions, no network, no randomness unless an rng is passed.
 *
 * Score = weighted average of the ACTIVE components (components with no data are dropped and the
 * remaining weights are renormalised so scores stay comparable):
 *   genre 0.30, mood 0.20, author 0.15, tag 0.15, length 0.10, affinity 0.10
 * then minus penalties, then a greedy diversity pass.
 */
export const WEIGHTS = { genre: 0.3, mood: 0.2, author: 0.15, tag: 0.15, length: 0.1, affinity: 0.1 };
export const AVOID_PENALTY = 0.6;
export const NEGATIVE_PENALTY = 0.15;
export const DIVERSITY_PENALTY = 0.08;

export interface Recommendation {
  book: Book;
  score: number;
  reasons: string[];
}

export interface RecommendResult {
  items: Recommendation[];
  /** True when there is no taste data yet; ordering is then just recency, not personalised. */
  coldStart: boolean;
}

export interface RecommendOptions {
  mood?: string | null;
  lengthPref?: LengthPref;
  limit?: number;
  includeFinished?: boolean;
  /** 'reread' recommends books she owns and has already finished; 'new' (default) recommends unread ones. */
  mode?: 'new' | 'reread';
}

const norm = (s: string): string => s.trim().toLowerCase();
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const addTo = (m: Map<string, number>, k: string, v: number): void => {
  m.set(k, (m.get(k) ?? 0) + v);
};

interface Learned {
  genre: Map<string, number>;
  author: Map<string, number>;
  tag: Map<string, number>;
  likedBooks: Book[];
  hidden: Set<string>;
  excluded: Set<string>;
  notForMe: Set<string>;
  hasSignal: boolean;
}

/** Signal per book from the user's own behaviour: rating, favourite, finished, feedback. */
function learn(books: Book[], profile: TasteProfile, feedback: Feedback[]): Learned {
  const genre = new Map<string, number>();
  const author = new Map<string, number>();
  const tag = new Map<string, number>();
  const byId = new Map(books.map(b => [b.id, b]));
  const likedBooks: Book[] = [];
  const hidden = new Set<string>();
  const excluded = new Set<string>();
  const notForMe = new Set<string>();
  let hasSignal =
    profile.favouriteGenres.length > 0 || profile.favouriteAuthors.length > 0 || profile.moods.length > 0;

  const apply = (b: Book, signal: number): void => {
    b.genres.forEach(g => addTo(genre, norm(g), signal));
    if (b.author) addTo(author, norm(b.author), signal);
    b.tags.forEach(t => addTo(tag, norm(t), signal));
  };

  for (const b of books) {
    let s = 0;
    if (b.rating != null) s += (b.rating - 3) / 2; // 1..5 -> -1..+1
    else if (b.status === 'finished') s += 0.2;
    if (b.favourite) s += 0.8;
    if (s !== 0) {
      apply(b, s);
      hasSignal = true;
    }
    if ((b.rating != null && b.rating >= 4) || b.favourite) likedBooks.push(b);
  }

  for (const f of feedback) {
    const b = byId.get(f.bookId);
    if (!b) continue;
    if (f.action === 'like' || f.action === 'more_like_this') {
      apply(b, 0.5);
      hasSignal = true;
      if (!likedBooks.includes(b)) likedBooks.push(b);
    } else if (f.action === 'not_for_me') {
      apply(b, -1);
      excluded.add(b.id);
      notForMe.add(b.id);
      hasSignal = true;
    } else if (f.action === 'hide') {
      hidden.add(b.id);
    } else if (f.action === 'already_read') {
      excluded.add(b.id);
    }
  }
  return { genre, author, tag, likedBooks, hidden, excluded, notForMe, hasSignal };
}

function jaccard(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const A = new Set(a.map(norm));
  const B = new Set(b.map(norm));
  let i = 0;
  A.forEach(x => { if (B.has(x)) i++; });
  return i / (A.size + B.size - i);
}

function bookSimilarity(a: Book, b: Book): number {
  const g = jaccard(a.genres, b.genres);
  const t = jaccard(a.tags, b.tags);
  const m = jaccard(a.moods, b.moods);
  const au = a.author && norm(a.author) === norm(b.author) ? 1 : 0;
  return 0.4 * g + 0.2 * t + 0.2 * m + 0.2 * au;
}

function lengthScore(pages: number | null, pref: LengthPref): number {
  if (pref === 'any') return 0.5;
  if (pages == null) return 0.5; // unknown length: neutral
  const [lo, hi] = pref === 'short' ? [0, 250] : pref === 'medium' ? [250, 450] : [450, Infinity];
  if (pages >= lo && pages <= hi) return 1;
  const dist = pages < lo ? lo - pages : pages - hi;
  return clamp(1 - dist / 200, 0, 1);
}

export function recommend(
  books: Book[],
  profile: TasteProfile,
  feedback: Feedback[],
  opts: RecommendOptions = {},
): RecommendResult {
  const limit = opts.limit ?? 10;
  const L = learn(books, profile, feedback);
  const mood = opts.mood ? norm(opts.mood) : null;
  const wantedMoods = mood ? [mood] : profile.moods.map(norm);
  const lengthPref = opts.lengthPref ?? profile.lengthPref;
  const favG = new Set(profile.favouriteGenres.map(norm));
  const avoidG = new Set(profile.avoidGenres.map(norm));
  const favA = new Set(profile.favouriteAuthors.map(norm));
  const likedTags = new Set<string>();
  L.tag.forEach((v, k) => { if (v > 0) likedTags.add(k); });

  const active = {
    genre: favG.size > 0 || [...L.genre.values()].some(v => v > 0),
    mood: wantedMoods.length > 0,
    author: favA.size > 0 || [...L.author.values()].some(v => v > 0),
    tag: likedTags.size > 0,
    length: lengthPref !== 'any',
    affinity: L.likedBooks.length > 0,
  };
  const coldStart = !L.hasSignal && !mood && !active.length;

  const reread = opts.mode === 'reread';
  const candidates = books.filter(b => {
    if (L.hidden.has(b.id)) return false;
    if (reread) return b.status === 'finished' && !L.notForMe.has(b.id); // 'already read' must not hide a reread pick
    if (L.excluded.has(b.id)) return false;
    if (b.status === 'reading') return false;
    if (b.status === 'finished' && !opts.includeFinished) return false;
    return true;
  });

  const scored: Recommendation[] = candidates.map(b => {
    const reasons: string[] = [];
    let num = 0;
    let den = 0;
    const add = (key: keyof typeof WEIGHTS, v: number): void => {
      if (active[key]) {
        num += WEIGHTS[key] * v;
        den += WEIGHTS[key];
      }
    };

    // genre: strongest matching genre (explicit favourite = 1, learned positive up to 1)
    let gBest = 0;
    let gName = '';
    let gNeg = 0;
    for (const g of b.genres) {
      const k = norm(g);
      const learned = L.genre.get(k) ?? 0;
      const v = clamp((favG.has(k) ? 1 : 0) + Math.max(0, learned) / 2, 0, 1);
      if (v > gBest) { gBest = v; gName = g; }
      if (learned < 0) gNeg = Math.max(gNeg, clamp(-learned / 2, 0, 1));
    }
    add('genre', gBest);
    if (gBest > 0) reasons.push(favG.has(norm(gName)) ? `Matches your favourite genre: ${gName}` : `You tend to enjoy ${gName}`);

    // mood
    if (active.mood) {
      const hits = wantedMoods.filter(m => b.moods.map(norm).includes(m));
      add('mood', hits.length / wantedMoods.length);
      if (hits.length) reasons.push(`Fits the mood: ${hits.join(', ')}`);
    }

    // author
    if (b.author) {
      const k = norm(b.author);
      const lv = clamp((favA.has(k) ? 1 : 0) + Math.max(0, L.author.get(k) ?? 0) / 2, 0, 1);
      add('author', lv);
      if (lv > 0) reasons.push(favA.has(k) ? `By a favourite author: ${b.author}` : `You rated ${b.author} highly`);
    } else add('author', 0);

    // tags
    const sharedTags = b.tags.filter(t => likedTags.has(norm(t)));
    add('tag', Math.min(1, sharedTags.length / 2));
    if (sharedTags.length) reasons.push(`Shares tags with books you liked: ${sharedTags.slice(0, 3).join(', ')}`);

    // length
    const ls = lengthScore(b.pages, lengthPref);
    add('length', ls);
    if (active.length && ls === 1 && b.pages != null) reasons.push(`Matches your preferred length (${b.pages} pages)`);

    // affinity: similarity to the user's top-rated / favourite / liked books
    if (active.affinity) {
      const sims = L.likedBooks.filter(x => x.id !== b.id).map(x => ({ x, s: bookSimilarity(b, x) }))
        .sort((p, q) => q.s - p.s);
      const top = sims.slice(0, 3);
      const avg = top.length ? top.reduce((a, c) => a + c.s, 0) / top.length : 0;
      add('affinity', avg);
      if (sims[0] && sims[0].s >= 0.3) reasons.push(`Similar to "${sims[0].x.title}", which you liked`);
    }

    let score = den > 0 ? num / den : 0;
    if (b.genres.some(g => avoidG.has(norm(g)))) {
      score -= AVOID_PENALTY;
      reasons.length = 0;
      reasons.push('Contains a genre you chose to avoid');
    }
    score -= gNeg * NEGATIVE_PENALTY;
    if (reread && b.rating != null) {
      score += (b.rating - 3) * 0.05;
      if (b.rating >= 4) reasons.unshift(`You rated it ${b.rating} stars. A good one to read again`);
    }
    return { book: b, score, reasons };
  });

  // Greedy diversity pass: repeatedly pick the best, penalise same primary genre / author.
  const pool = [...scored].sort((a, b) => b.score - a.score || b.book.createdAt - a.book.createdAt);
  const picked: Recommendation[] = [];
  const seenG = new Map<string, number>();
  const seenA = new Map<string, number>();
  while (pool.length && picked.length < limit) {
    let bestI = 0;
    let bestV = -Infinity;
    pool.forEach((r, i) => {
      const g = norm(r.book.genres[0] ?? '');
      const a = norm(r.book.author);
      const v = r.score - DIVERSITY_PENALTY * ((g && seenG.get(g)) || 0) - DIVERSITY_PENALTY * ((a && seenA.get(a)) || 0);
      if (v > bestV) { bestV = v; bestI = i; }
    });
    const [r] = pool.splice(bestI, 1);
    const g = norm(r.book.genres[0] ?? '');
    const a = norm(r.book.author);
    if (g) addTo(seenG, g, 1);
    if (a) addTo(seenA, a, 1);
    picked.push(r);
  }

  const items = coldStart
    ? picked.map(r => ({ ...r, reasons: ['Add favourite genres or rate a few books to personalise this'] }))
    : picked;
  return { items, coldStart };
}

/** "More like this": books most similar to `seed`, from the whole library. */
export function similarTo(seed: Book, books: Book[], limit = 5): Recommendation[] {
  return books
    .filter(b => b.id !== seed.id)
    .map(b => ({ b, s: bookSimilarity(seed, b) }))
    .filter(x => x.s > 0)
    .sort((p, q) => q.s - p.s)
    .slice(0, limit)
    .map(({ b, s }) => {
      const reasons: string[] = [];
      const sharedG = b.genres.filter(g => seed.genres.map(norm).includes(norm(g)));
      if (sharedG.length) reasons.push(`Same genre: ${sharedG.join(', ')}`);
      if (seed.author && norm(seed.author) === norm(b.author)) reasons.push(`Same author: ${b.author}`);
      const sharedM = b.moods.filter(m => seed.moods.map(norm).includes(norm(m)));
      if (sharedM.length) reasons.push(`Same mood: ${sharedM.join(', ')}`);
      return { book: b, score: s, reasons };
    });
}

/** Random unread pick that respects avoid-genres, hidden and excluded books. */
export function surpriseMe(
  books: Book[], profile: TasteProfile, feedback: Feedback[], rng: () => number = Math.random,
): Recommendation | null {
  const L = learn(books, profile, feedback);
  const avoid = new Set(profile.avoidGenres.map(norm));
  const pool = books.filter(b =>
    (b.status === 'tbr' || b.status === 'paused') && !L.hidden.has(b.id) && !L.excluded.has(b.id) &&
    !b.genres.some(g => avoid.has(norm(g))));
  if (!pool.length) return null;
  const book = pool[Math.floor(rng() * pool.length) % pool.length];
  return { book, score: 0, reasons: ['A random pick from your unread books'] };
}
