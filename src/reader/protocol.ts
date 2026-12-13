/** Messages between React Native and the EPUB page running in the WebView. */
import type { HighlightColour, ReaderFont, ReaderTheme } from '../domain/types';

export interface TocItem { label: string; href: string; depth: number }
export interface HighlightPayload { id: string; cfi: string; colour: HighlightColour }

/** WebView -> React Native */
export type FromWeb =
  | { type: 'ready' }
  | { type: 'rendered' }
  | { type: 'locations' }
  | { type: 'relocated'; cfi: string; percentage: number; href: string; atEnd: boolean; locationsReady: boolean }
  | { type: 'selected'; cfi: string; text: string }
  | { type: 'highlightTap'; id: string }
  | { type: 'tap' }
  | { type: 'toc'; items: TocItem[] }
  | { type: 'meta'; title: string; author: string }
  | { type: 'error'; message: string };

/** React Native -> WebView */
export type ToWeb =
  | { type: 'chunk'; data: string }
  | { type: 'open'; cfi: string | null; highlights: HighlightPayload[] }
  | { type: 'settings'; theme: ReaderTheme; fontSize: number; fontFamily: ReaderFont; lineHeight: number; margin: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'goto'; target: string }
  | ({ type: 'addHighlight' } & HighlightPayload)
  | { type: 'removeHighlight'; id: string }
  | { type: 'clearSelection' };

const KNOWN = ['ready', 'rendered', 'locations', 'relocated', 'selected', 'highlightTap', 'tap', 'toc', 'meta', 'error'];

/** Safely parses a WebView message; returns null for anything malformed or unknown. */
export function parseFromWeb(raw: string): FromWeb | null {
  try {
    const m = JSON.parse(raw);
    if (!m || typeof m !== 'object' || !KNOWN.includes(m.type)) return null;
    if (m.type === 'relocated' && (typeof m.cfi !== 'string' || typeof m.percentage !== 'number')) return null;
    if (m.type === 'selected' && (typeof m.cfi !== 'string' || typeof m.text !== 'string')) return null;
    if (m.type === 'highlightTap' && typeof m.id !== 'string') return null;
    if (m.type === 'toc' && !Array.isArray(m.items)) return null;
    return m as FromWeb;
  } catch {
    return null;
  }
}

/** JS snippet that delivers a message to the page. JSON is embedded as a literal, never concatenated into code. */
export function toWebScript(msg: ToWeb): string {
  return `window.__rn(${JSON.stringify(msg)});true;`;
}

export function chunkString(s: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size));
  return out;
}
