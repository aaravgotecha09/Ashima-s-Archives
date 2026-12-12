import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import * as repo from '../db/repo';
import { formatDuration, readingSecondsByBook } from '../domain/stats';
import { MOODS } from '../domain/types';
import { Btn, Chip, ChipRow, Field, H, Label, Stars } from './ui';

/** Create or edit the Memory Card of a finished book. Opened via store.openCard(bookId). */
export function MemoryCardEditor(): React.JSX.Element {
  const { theme: t, db, books, highlights, memoryCards, sessions, cardFor, closeCard, reload } = useStore();
  const book = books.find(b => b.id === cardFor) ?? null;
  const card = memoryCards.find(c => c.bookId === cardFor) ?? null;
  const [quote, setQuote] = useState('');
  const [thoughts, setThoughts] = useState('');
  const [mood, setMood] = useState<string | null>(null);
  const [rating, setRating] = useState<number | null>(null);

  useEffect(() => {
    setQuote(card?.favouriteQuote ?? '');
    setThoughts(card?.thoughts ?? '');
    setMood(card?.mood ?? null);
    setRating(book?.rating ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardFor]);

  if (!book) return <Modal visible={false} />;
  const quotes = highlights.filter(h => h.bookId === book.id);
  const secs = readingSecondsByBook(sessions).get(book.id) ?? 0;

  const save = async (): Promise<void> => {
    await repo.saveMemoryCard(db, book.id, { favouriteQuote: quote, thoughts, mood });
    if (rating !== book.rating) await repo.updateBook(db, { ...book, rating });
    await reload();
    closeCard();
  };

  const remove = (): void => {
    Alert.alert('Delete this Memory Card?', 'The book, its highlights and your journal stay. Only the card is removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await repo.deleteMemoryCard(db, book.id); await reload(); closeCard(); } },
    ]);
  };

  return (
    <Modal visible animationType="slide" transparent onRequestClose={closeCard}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: t.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '94%' }}>
          <ScrollView contentContainerStyle={{ padding: 18 }} keyboardShouldPersistTaps="handled">
            <H size={22}>{card ? 'Memory Card' : 'You finished a book'}</H>
            <Text style={{ color: t.text, fontFamily: 'serif', fontSize: 18 }}>{book.title}</Text>
            {!!book.author && <Text style={{ color: t.textMuted }}>{book.author}</Text>}
            <Text style={{ color: t.textMuted, marginTop: 6 }}>
              Completed {new Date(card?.completedAt ?? Date.now()).toLocaleDateString()} · Reading time {formatDuration(secs)}
            </Text>

            <Label>YOUR RATING</Label>
            <Stars value={rating} onChange={setRating} />

            <Label>THE MOOD YOU FELT</Label>
            <ChipRow>{MOODS.map(m => <Chip key={m} label={m} on={mood === m} onPress={() => setMood(mood === m ? null : m)} />)}</ChipRow>

            <Label>FAVOURITE QUOTE</Label>
            {quotes.length > 0 && (
              <>
                <Text style={{ color: t.textMuted, fontSize: 12, marginBottom: 6 }}>Pick one of your highlights, or type your own below.</Text>
                <ChipRow>
                  {quotes.map(h => (
                    <Chip key={h.id} label={h.text.length > 48 ? `${h.text.slice(0, 48)}…` : h.text} on={quote === h.text} onPress={() => setQuote(quote === h.text ? '' : h.text)} />
                  ))}
                </ChipRow>
              </>
            )}
            <Field label="Quote" value={quote} onChangeText={setQuote} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />

            <Field label="Your thoughts" value={thoughts} onChangeText={setThoughts} multiline style={{ minHeight: 110, textAlignVertical: 'top' }} />

            <View style={{ flexDirection: 'row', marginTop: 6 }}>
              <Btn label={card ? 'Cancel' : 'Not now'} kind="ghost" onPress={closeCard} style={{ flex: 1, marginRight: 8 }} />
              <Btn label="Save card" onPress={save} style={{ flex: 1 }} />
            </View>
            {card && <Btn label="Delete card" kind="danger" onPress={remove} style={{ marginTop: 12 }} />}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
