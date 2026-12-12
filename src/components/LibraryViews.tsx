import React from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { HARD_COPY_LABEL, progressOf } from '../domain/physical';
import { STATUS_LABEL, type Book } from '../domain/types';
import { CoverArt } from './CoverArt';

export function ListView(props: { books: Book[]; onOpen: (b: Book) => void; onPreview?: (b: Book) => void }): React.JSX.Element {
  const { theme: t, progress } = useStore();
  return (
    <View style={{ paddingHorizontal: 16 }}>
      {props.books.map(b => {
        const pct = progressOf(b, progress);
        return (
          <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`${b.title}${b.author ? ' by ' + b.author : ''}`}
            onPress={() => props.onOpen(b)} onLongPress={() => props.onPreview?.(b)}
            style={{ flexDirection: 'row', backgroundColor: t.panel, borderRadius: 12, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: t.woodDark }}>
            <CoverArt book={b} width={52} />
            <View style={{ flex: 1, marginLeft: 12, justifyContent: 'center' }}>
              <Text numberOfLines={2} style={{ color: t.text, fontFamily: 'serif', fontSize: 16, fontWeight: '700' }}>{b.title}</Text>
              {!!b.author && <Text numberOfLines={1} style={{ color: t.textMuted }}>{b.author}</Text>}
              {b.format === 'physical' && <Text style={{ color: t.accent, fontSize: 12, marginTop: 2 }}>{`🎁 ${HARD_COPY_LABEL}`}</Text>}
              <Text style={{ color: t.accent, fontSize: 12, marginTop: 4 }}>
                {b.format === 'physical' && b.status === 'tbr' ? 'Not started' : STATUS_LABEL[b.status]}{b.rating ? `  ·  ${'★'.repeat(b.rating)}` : ''}{b.favourite ? '  ·  ♥' : ''}{pct > 0 ? `  ·  ${Math.round(pct * 100)}%` : ''}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CoverWall(props: { books: Book[]; onOpen: (b: Book) => void; onPreview?: (b: Book) => void }): React.JSX.Element {
  const { width } = useWindowDimensions();
  const gap = 12;
  const cw = Math.floor((width - gap * 4) / 3);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: gap / 2 }}>
      {props.books.map(b => (
        <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`${b.title}${b.author ? ' by ' + b.author : ''}`}
          onPress={() => props.onOpen(b)} onLongPress={() => props.onPreview?.(b)} style={{ margin: gap / 2 }}>
          <CoverArt book={b} width={cw} />
        </Pressable>
      ))}
    </View>
  );
}
