import React from 'react';
import { Text, View } from 'react-native';
import { COVER_PALETTES, effectiveCover, type CoverDesign } from '../domain/cover';
import type { Book } from '../domain/types';

/** Generated book cover (no image files): colour, pattern, optional symbol, title and author. 2:3 ratio. */
export function CoverArt(props: { book: Pick<Book, 'id' | 'title' | 'author' | 'cover'> & { format?: Book['format'] }; width: number; design?: CoverDesign }): React.JSX.Element {
  const { book, width } = props;
  const d = props.design ?? effectiveCover(book);
  const pal = COVER_PALETTES[d.palette];
  const h = Math.round(width * 1.5);
  const k = width / 120; // scale factor so tiny covers stay legible
  const bar = (top: number, thick: number, op = 0.8): React.JSX.Element => (
    <View style={{ position: 'absolute', left: 0, right: 0, top, height: thick, backgroundColor: pal.fg, opacity: op }} />
  );
  return (
    <View accessibilityLabel={`Cover of ${book.title}`} style={{ width, height: h, backgroundColor: pal.bg, borderRadius: 4 * k, overflow: 'hidden', elevation: 3 }}>
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 * k, backgroundColor: '#000', opacity: 0.25 }} />
      {d.pattern === 'bands' && (<>{bar(10 * k, 2 * k)}{bar(15 * k, 1 * k, 0.5)}{bar(h - 14 * k, 2 * k)}</>)}
      {d.pattern === 'stripes' && Array.from({ length: 10 }).map((_, i) => (
        <View key={i} style={{ position: 'absolute', top: 0, bottom: 0, left: (i + 1) * (width / 11), width: 1, backgroundColor: pal.fg, opacity: 0.15 }} />
      ))}
      {d.pattern === 'dots' && Array.from({ length: 12 }).map((_, i) => (
        <View key={i} style={{ position: 'absolute', left: (i % 3) * (width / 3) + width / 6 - 2 * k, top: Math.floor(i / 3) * (h / 4) + h / 8 - 2 * k, width: 4 * k, height: 4 * k, borderRadius: 2 * k, backgroundColor: pal.fg, opacity: 0.18 }} />
      ))}
      {d.pattern === 'frame' && (
        <View style={{ position: 'absolute', left: 8 * k, right: 8 * k, top: 8 * k, bottom: 8 * k, borderWidth: Math.max(1, 1.5 * k), borderColor: pal.fg, opacity: 0.6 }} />
      )}
      {d.symbol && <Text style={{ position: 'absolute', alignSelf: 'center', top: h * 0.2, fontSize: 28 * k }}>{d.symbol}</Text>}
      <View style={{ position: 'absolute', left: 12 * k, right: 12 * k, top: d.symbol ? h * 0.46 : h * 0.3, bottom: 22 * k, justifyContent: 'flex-start' }}>
        <Text numberOfLines={4} style={{ color: pal.fg, fontFamily: 'serif', fontWeight: '700', fontSize: Math.max(8, 13 * k), textAlign: 'center' }}>{book.title}</Text>
      </View>
      {book.format === 'physical' && (
        <View accessibilityLabel="Hard copy" style={{ position: 'absolute', right: 5 * k, top: 5 * k, width: 20 * k, height: 20 * k, borderRadius: 10 * k, backgroundColor: '#d4a64a', alignItems: 'center', justifyContent: 'center', borderWidth: Math.max(1, k), borderColor: '#8a6a2a' }}>
          <Text style={{ fontSize: Math.max(6, 8 * k), fontWeight: '800', color: '#3a2a10' }}>HC</Text>
        </View>
      )}
      {!!book.author && (
        <Text numberOfLines={1} style={{ position: 'absolute', left: 8 * k, right: 8 * k, bottom: 8 * k, color: pal.fg, opacity: 0.85, fontSize: Math.max(7, 9 * k), textAlign: 'center' }}>{book.author}</Text>
      )}
    </View>
  );
}
