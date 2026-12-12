import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import type { ShelfView } from '../domain/shelves';
import type { Book } from '../domain/types';
import { shelfPalette, type ShelfPalette } from '../theme/shelfStyle';
import { BookSpine, SPINE_H_MAX } from './BookSpine';

function Wallpaper(props: { p: ShelfPalette }): React.JSX.Element | null {
  const { wallpaper, woodLight } = props.p;
  if (wallpaper === 'plain') return null;
  const common = { position: 'absolute' as const, backgroundColor: woodLight, opacity: 0.12 };
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      {wallpaper === 'stripes' && Array.from({ length: 24 }).map((_, i) => (
        <View key={i} style={{ ...common, top: 0, bottom: 0, left: `${(i + 1) * 4}%`, width: 2 }} />
      ))}
      {wallpaper === 'dots' && Array.from({ length: 40 }).map((_, i) => (
        <View key={i} style={{ ...common, left: `${(i % 10) * 10 + 4}%`, top: `${Math.floor(i / 10) * 25 + 10}%`, width: 6, height: 6, borderRadius: 3 }} />
      ))}
      {wallpaper === 'panel' && (
        <View style={{ position: 'absolute', top: 14, bottom: 8, left: 6, right: 6, borderWidth: 2, borderColor: woodLight, opacity: 0.25, borderRadius: 3 }} />
      )}
    </View>
  );
}

/** One wooden shelf: back panel with wallpaper, row of spines, and a lit board underneath. */
export function ShelfRow(props: { shelf: ShelfView; onOpen: (b: Book) => void; onPreview?: (b: Book) => void }): React.JSX.Element {
  const { theme: t, settings } = useStore();
  const p = shelfPalette(t, settings);
  const { shelf } = props;
  return (
    <View style={{ marginBottom: 22 }}>
      <Text style={{ color: t.accent, fontFamily: 'serif', fontSize: 15, marginLeft: 16, marginBottom: 6, letterSpacing: 1 }}>
        {shelf.title.toUpperCase()}
      </Text>
      <View style={{ marginHorizontal: 8, backgroundColor: p.wall, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderLeftWidth: 6, borderRightWidth: 6, borderColor: p.woodDark, overflow: 'hidden' }}>
        <Wallpaper p={p} />
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 14, backgroundColor: '#000', opacity: 0.35 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ alignItems: 'flex-end', paddingHorizontal: 10, paddingTop: 22, minHeight: SPINE_H_MAX + 24, minWidth: '100%' }}>
          {shelf.books.length === 0 ? (
            <Text style={{ color: t.textMuted, paddingBottom: 14 }}>Empty shelf. Open a book and add it here.</Text>
          ) : shelf.books.map((b, i) => <BookSpine key={b.id} book={b} index={i} onPress={props.onOpen} onLongPress={props.onPreview} />)}
        </ScrollView>
      </View>
      <View style={{ marginHorizontal: 2 }}>
        <View style={{ height: 6, backgroundColor: p.woodLight, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
        <View style={{ height: 12, backgroundColor: p.wood }} />
        <View style={{ height: 5, backgroundColor: p.woodDark }} />
        <View pointerEvents="none" style={{ height: 14, backgroundColor: '#000', opacity: 0.25 }} />
      </View>
    </View>
  );
}

export function GridView(props: { books: Book[]; onOpen: (b: Book) => void; onPreview?: (b: Book) => void }): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, alignItems: 'flex-end' }}>
      {props.books.map((b, i) => (
        <View key={b.id} style={{ marginBottom: 14, marginRight: 4 }}><BookSpine book={b} index={i} onPress={props.onOpen} onLongPress={props.onPreview} /></View>
      ))}
    </View>
  );
}
