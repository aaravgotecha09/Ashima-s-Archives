import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import type { ShelfView } from '../domain/shelves';
import type { Book } from '../domain/types';
import { BookSpine, SPINE_H_MAX } from './BookSpine';

/** One wooden shelf: back panel, row of spines, and a lit board underneath. */
export function ShelfRow(props: { shelf: ShelfView; onOpen: (b: Book) => void }): React.JSX.Element {
  const { theme: t } = useStore();
  const { shelf } = props;
  return (
    <View style={{ marginBottom: 22 }}>
      <Text style={{ color: t.accent, fontFamily: 'serif', fontSize: 15, marginLeft: 16, marginBottom: 6, letterSpacing: 1 }}>
        {shelf.title.toUpperCase()}
      </Text>
      <View style={{ marginHorizontal: 8, backgroundColor: t.wall, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderLeftWidth: 6, borderRightWidth: 6, borderColor: t.woodDark }}>
        {/* inner top shadow */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 14, backgroundColor: '#000', opacity: 0.35 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ alignItems: 'flex-end', paddingHorizontal: 10, paddingTop: 22, minHeight: SPINE_H_MAX + 24, minWidth: '100%' }}>
          {shelf.books.length === 0 ? (
            <Text style={{ color: t.textMuted, fontStyle: 'normal', paddingBottom: 14 }}>
              Empty shelf. Open a book and add it here.
            </Text>
          ) : shelf.books.map((b, i) => <BookSpine key={b.id} book={b} index={i} onPress={props.onOpen} />)}
        </ScrollView>
      </View>
      {/* board */}
      <View style={{ marginHorizontal: 2 }}>
        <View style={{ height: 6, backgroundColor: t.woodLight, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
        <View style={{ height: 12, backgroundColor: t.wood }} />
        <View style={{ height: 5, backgroundColor: t.woodDark }} />
        <View pointerEvents="none" style={{ height: 14, backgroundColor: '#000', opacity: 0.25 }} />
      </View>
    </View>
  );
}

/** Grid alternative to the shelf view: same spines wrapped into rows. */
export function GridView(props: { books: Book[]; onOpen: (b: Book) => void }): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, alignItems: 'flex-end' }}>
      {props.books.map((b, i) => (
        <View key={b.id} style={{ marginBottom: 14, marginRight: 4 }}><BookSpine book={b} index={i} onPress={props.onOpen} /></View>
      ))}
    </View>
  );
}
