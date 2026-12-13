import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { Btn, Chip, ChipRow, Empty, Field, H, Label, Stars } from '../components/ui';
import * as repo from '../db/repo';
import { JournalEntry, MOODS } from '../domain/types';
import { journalPrompts } from '../domain/prompts';

interface Draft { id: string | null; bookId: string | null; body: string; mood: string | null; rating: number | null; tags: string }
const blank: Draft = { id: null, bookId: null, body: '', mood: null, rating: null, tags: '' };

export function JournalScreen(): React.JSX.Element {
  const { theme: t, db, books, journal, reload } = useStore();
  const [d, setD] = useState<Draft | null>(null);

  const edit = (e: JournalEntry): void =>
    setD({ id: e.id, bookId: e.bookId, body: e.body, mood: e.mood, rating: e.rating, tags: e.tags.join(', ') });

  const save = async (): Promise<void> => {
    if (!d || !d.body.trim()) { Alert.alert('Write something first', 'A journal entry needs some text.'); return; }
    const input = {
      bookId: d.bookId, body: d.body.trim(), mood: d.mood, rating: d.rating,
      tags: Array.from(new Set(d.tags.split(',').map(x => x.trim()).filter(Boolean))),
    };
    if (d.id) await repo.updateJournal(db, d.id, input); else await repo.addJournal(db, input);
    await reload();
    setD(null);
  };

  const del = (): void => {
    if (!d?.id) return;
    const id = d.id;
    Alert.alert('Delete entry?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await repo.deleteJournal(db, id); await reload(); setD(null); } },
    ]);
  };

  const titleOf = (id: string | null): string | null => (id ? books.find(b => b.id === id)?.title ?? null : null);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <H size={26}>Reading journal</H>
        <Btn label="＋ New entry" onPress={() => setD(blank)} />
        <View style={{ marginTop: 16 }}>
          {journal.length === 0 && <Empty title="No entries yet" body="Capture how a book made you feel, favourite moments, or thoughts to remember." />}
          {journal.map(e => (
            <Pressable key={e.id} accessibilityRole="button" onPress={() => edit(e)}
              style={{ backgroundColor: t.panel, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: t.woodDark }}>
              <Text style={{ color: t.textMuted, fontSize: 12 }}>
                {new Date(e.createdAt).toLocaleDateString()}{titleOf(e.bookId) ? ` · ${titleOf(e.bookId)}` : ''}{e.mood ? ` · ${e.mood}` : ''}
              </Text>
              {e.rating != null && <Text style={{ color: t.accent }}>{'★'.repeat(e.rating)}{'☆'.repeat(5 - e.rating)}</Text>}
              <Text numberOfLines={4} style={{ color: t.text, marginTop: 6 }}>{e.body}</Text>
              {e.tags.length > 0 && <Text style={{ color: t.accent, fontSize: 12, marginTop: 6 }}>{e.tags.map(x => `#${x}`).join(' ')}</Text>}
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Modal visible={!!d} animationType="slide" transparent onRequestClose={() => setD(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: t.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '92%' }}>
            {d && (
              <ScrollView contentContainerStyle={{ padding: 18 }} keyboardShouldPersistTaps="handled">
                <H size={22}>{d.id ? 'Edit entry' : 'New entry'}</H>
                <Label>ABOUT WHICH BOOK? (optional)</Label>
                <ChipRow>
                  <Chip label="No book" on={d.bookId === null} onPress={() => setD({ ...d, bookId: null })} />
                  {books.map(b => <Chip key={b.id} label={b.title} on={d.bookId === b.id} onPress={() => setD({ ...d, bookId: b.id })} />)}
                </ChipRow>
                <Label>NEED INSPIRATION? TAP A PROMPT</Label>
                <ChipRow>
                  {journalPrompts({
                    book: books.find(b => b.id === d.bookId) ?? books.find(b => b.status === 'reading') ?? books.find(b => b.status === 'finished') ?? null,
                    mood: d.mood, seed: Math.floor(Date.now() / 86400000),
                  }).map(p => <Chip key={p} label={p} on={false} onPress={() => setD({ ...d, body: d.body ? `${d.body}\n\n${p}\n` : `${p}\n` })} />)}
                </ChipRow>
                <Field label="Your thoughts" value={d.body} onChangeText={x => setD({ ...d, body: x })} multiline
                  style={{ minHeight: 120, textAlignVertical: 'top' }} />
                <Label>MOOD</Label>
                <ChipRow>{MOODS.map(m => <Chip key={m} label={m} on={d.mood === m} onPress={() => setD({ ...d, mood: d.mood === m ? null : m })} />)}</ChipRow>
                <Label>RATING</Label>
                <Stars value={d.rating} onChange={v => setD({ ...d, rating: v })} />
                <Field label="Tags (comma separated)" value={d.tags} onChangeText={x => setD({ ...d, tags: x })} autoCapitalize="none" />
                <View style={{ flexDirection: 'row', marginTop: 10 }}>
                  <Btn label="Cancel" kind="ghost" onPress={() => setD(null)} style={{ flex: 1, marginRight: 8 }} />
                  <Btn label="Save" onPress={save} style={{ flex: 1 }} />
                </View>
                {d.id && <Btn label="Delete entry" kind="danger" onPress={del} style={{ marginTop: 12 }} />}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}
