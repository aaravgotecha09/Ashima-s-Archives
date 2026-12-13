import { hashStr } from '../theme/themes';

export type CoverPattern = 'plain' | 'bands' | 'dots' | 'stripes' | 'frame';

export interface CoverDesign {
  palette: number; // index into COVER_PALETTES
  pattern: CoverPattern;
  symbol: string | null;
}

export const COVER_PALETTES = [
  { name: 'Crimson', bg: '#7a2e2e', fg: '#f6ead3', colour: 'red' },
  { name: 'Forest', bg: '#2e4a3a', fg: '#f1ead2', colour: 'green' },
  { name: 'Navy', bg: '#2f3e5c', fg: '#f1ead2', colour: 'blue' },
  { name: 'Gold', bg: '#8a6a2a', fg: '#fbf1d4', colour: 'gold' },
  { name: 'Plum', bg: '#4a2f5a', fg: '#f3e6f5', colour: 'purple' },
  { name: 'Chestnut', bg: '#5c3a24', fg: '#f6ead3', colour: 'brown' },
  { name: 'Teal', bg: '#244f52', fg: '#e8f3f1', colour: 'teal' },
  { name: 'Rose', bg: '#a0505f', fg: '#fdf0f0', colour: 'pink' },
  { name: 'Olive', bg: '#3d4a28', fg: '#f1ead2', colour: 'green' },
  { name: 'Rust', bg: '#8a4a2a', fg: '#fbeedd', colour: 'orange' },
  { name: 'Slate', bg: '#3a4452', fg: '#e9eef4', colour: 'grey' },
  { name: 'Ivory', bg: '#e8dcc0', fg: '#3a2c1c', colour: 'white' },
] as const;

export const COVER_PATTERNS: CoverPattern[] = ['plain', 'bands', 'dots', 'stripes', 'frame'];
export const COVER_SYMBOLS = ['🌹', '🗡️', '🌙', '🔥', '🌊', '🕯️', '🍂', '🦋', '⭐', '🐉', '🗝️', '🌸'];

/** Every book gets a stable automatic design until she designs one. */
export function defaultCover(bookId: string): CoverDesign {
  const h = hashStr(bookId);
  return { palette: h % COVER_PALETTES.length, pattern: COVER_PATTERNS[(h >> 5) % COVER_PATTERNS.length], symbol: null };
}

export function parseCover(raw: unknown): CoverDesign | null {
  if (typeof raw !== 'string') return null;
  try {
    const c = JSON.parse(raw);
    if (!c || typeof c !== 'object') return null;
    const palette = Number(c.palette);
    if (!Number.isInteger(palette) || palette < 0 || palette >= COVER_PALETTES.length) return null;
    if (!COVER_PATTERNS.includes(c.pattern)) return null;
    const symbol = typeof c.symbol === 'string' && COVER_SYMBOLS.includes(c.symbol) ? c.symbol : null;
    return { palette, pattern: c.pattern, symbol };
  } catch {
    return null;
  }
}

export const effectiveCover = (b: { id: string; cover: CoverDesign | null }): CoverDesign => b.cover ?? defaultCover(b.id);
/** The spine takes its colour from the cover, so spine and cover always match. */
export const spineColourOf = (b: { id: string; cover: CoverDesign | null }): string => COVER_PALETTES[effectiveCover(b).palette].bg;
export const colourNameOf = (b: { id: string; cover: CoverDesign | null }): string => COVER_PALETTES[effectiveCover(b).palette].colour;
