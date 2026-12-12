import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { spineLook } from '../components/BookSpine';
import { Btn, Chip, ChipRow, Empty, H } from '../components/ui';
import * as repo from '../db/repo';
import { filterQuotes } from '../domain/quotes';
import { formatDuration, readingSecondsByBook } from '../domain/stats';

export function CabinetScreen(): React.JSX.Element {
  const { theme: t, db, books, memoryCards, highlights, sessions, openCard, reload } = useStore();
  const [tab, setTab] = useState<'cards' | 'quotes'>('cards');
  const [q, setQ] = useState('');
  const secs = useMemo(() => readingSecondsByBook(sessions), [sessions]);
  const quotes = useMemo(() => filterQuotes(highlights, books, q), [highlights, books, q]);
  const withCard = new Set(memoryCards.map(c => c.bookId));
  const pending = books.filter(b => b.status === 'finished' && !withCard.has(b.id));

  const delQuote = (id: string): void => {
    Alert.alert('Delete this highlight?', 'It will also disappear from the book.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await repo.deleteHighlight(db, id); await reload(); } },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <H size={26}>Memory Cabinet</H>
        <ChipRow>
          <Chip label={`Cards (${memoryCards.length})`} on={tab === 'cards'} onPress={() => setTab('cards')} />
          <Chip label={`Quote Vault (${highlights.length})`} on={tab === 'quotes'} onPress={() => setTab('quotes')} />
        </ChipRow>

        {tab === 'cards' && (
          <>
            {pending.length > 0 && (
              <View style={{ marginBottom: 14 }}>
                <Text style={{ color: t.textMuted, marginBottom: 8 }}>Finished books waiting for a card:</Text>
                {pending.map(b => (
                  <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                    <Text numberOfLines={1} style={{ color: t.text, flex: 1 }}>{b.title}</Text>
                    <Btn label="Create card" kind="ghost" onPress={() => openCard(b.id)} />
                  </View>
                ))}
              </View>
            )}
            {memoryCards.length === 0 && pending.length === 0 && (
              <Empty title="Nothing archived yet" body="When you finish a book, a card saves your rating, favourite quote, thoughts, mood and reading time." />
            )}
            {memoryCards.map(c => {
              const b = books.find(x => x.id === c.bookId);
              if (!b) return null;
              const look = spineLook(b, t.spines);
              return (
                <View key={c.bookId} style={{ flexDirection: 'row', backgroundColor: t.panel, borderRadius: 14, marginBottom: 14, borderWidth: 1, borderColor: t.woodDark, overflow: 'hidden' }}>
                  <View style={{ width: 14, backgroundColor: look.color }} />
                  <View style={{ flex: 1, padding: 14 }}>
                    <Text style={{ color: t.text, fontFamily: 'serif', fontSize: 19, fontWeight: '700' }}>{b.title}</Text>
                    {!!b.author && <Text style={{ color: t.textMuted }}>{b.author}</Text>}
                    <Text style={{ color: t.accent, marginTop: 6 }}>
                      {b.rating ? '★'.repeat(b.rating) + '☆'.repeat(5 - b.rating) : 'Not rated'}{c.mood ? `  ·  felt ${c.mood}` : ''}
                    </Text>
                    <Text style={{ color: t.textMuted, fontSize: 12, marginTop: 2 }}>
                      Completed {new Date(c.completedAt).toLocaleDateString()} · {formatDuration(secs.get(b.id) ?? 0)} reading
                    </Text>
                    {!!c.favouriteQuote && <Text style={{ color: t.text, fontFamily: 'serif', fontSize: 15, marginTop: 10 }}>“{c.favouriteQuote}”</Text>}
                    {!!c.thoughts && <Text style={{ color: t.textMuted, marginTop: 8 }}>{c.thoughts}</Text>}
                    <Btn label="Edit card" kind="ghost" onPress={() => openCard(b.id)} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
                  </View>
                </View>
              );
            })}
          </>
        )}

        {tab === 'quotes' && (
          <>
            <TextInput
              accessibilityLabel="Search quotes" value={q} onChangeText={setQ} placeholder="Search quotes, notes, books…" placeholderTextColor={t.textMuted}
              style={{ color: t.text, backgroundColor: t.panelAlt, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, borderWidth: 1, borderColor: t.woodDark, marginBottom: 12 }} />
            {highlights.length === 0 && <Empty title="No quotes yet" body="Highlight text while reading and it is saved here, searchable across every book." />}
            {highlights.length > 0 && quotes.length === 0 && <Text style={{ color: t.textMuted }}>No quotes match “{q}”.</Text>}
            {quotes.map(v => (
              <View key={v.highlight.id} style={{ backgroundColor: t.panel, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: t.woodDark }}>
                <Text style={{ color: t.text, fontFamily: 'serif', fontSize: 16 }}>“{v.highlight.text}”</Text>
                {!!v.highlight.note && <Text style={{ color: t.accent, marginTop: 6 }}>Note: {v.highlight.note}</Text>}
                <Text style={{ color: t.textMuted, fontSize: 12, marginTop: 6 }}>{v.bookTitle}{v.author ? ` · ${v.author}` : ''}</Text>
                <View style={{ flexDirection: 'row', marginTop: 8 }}>
                  <Btn label="Memory card" kind="ghost" onPress={() => openCard(v.highlight.bookId)} style={{ marginRight: 8 }} />
                  <Btn label="Delete" kind="danger" onPress={() => delQuote(v.highlight.id)} />
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
