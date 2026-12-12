import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import * as repo from '../db/repo';
import { Book, BookStatus, GENRES, MOODS, STATUS_LABEL } from '../domain/types';
import { Btn, Chip, ChipRow, Field, H, Label, Stars } from './ui';

const toggle = (a: string[], v: string): string[] => (a.includes(v) ? a.filter(x => x !== v) : [...a, v]);
const splitTags = (s: string): string[] =>
  Array.from(new Set(s.split(',').map(x => x.trim()).filter(Boolean)));

export function BookDetail(props: { book: Book | null; onClose: () => void }): React.JSX.Element {
  const { theme: t, db, shelves, shelfBooks, reload, openReader, openCard, progress } = useStore();
  const [b, setB] = useState<Book | null>(props.book);
  const [tags, setTags] = useState('');
  const [pages, setPages] = useState('');

  useEffect(() => {
    setB(props.book);
    setTags(props.book?.tags.join(', ') ?? '');
    setPages(props.book?.pages != null ? String(props.book.pages) : '');
    // Only reset when a different book is opened, so a data reload (e.g. toggling a shelf)
    // does not wipe unsaved edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.book?.id]);

  if (!b) return <Modal visible={false} />;
  const book = b;
  const set = (p: Partial<Book>): void => setB({ ...book, ...p });

  const save = async (): Promise<void> => {
    const n = parseInt(pages, 10);
    const status = book.status;
    await repo.updateBook(db, {
      ...book, tags: splitTags(tags), pages: Number.isFinite(n) && n > 0 ? n : null,
      lastReadAt: status === 'reading' ? Date.now() : book.lastReadAt,
    });
    await reload();
    props.onClose();
  };

  const remove = (): void => {
    Alert.alert('Delete this book?', `"${book.title}" will be removed from your library and its copy deleted from this app. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await repo.deleteBook(db, book.id); await reload(); props.onClose(); } },
    ]);
  };

  const inShelf = (sid: string): boolean => shelfBooks.some(x => x.shelfId === sid && x.bookId === book.id);
  const toggleShelf = async (sid: string): Promise<void> => {
    if (inShelf(sid)) await repo.removeFromShelf(db, sid, book.id); else await repo.addToShelf(db, sid, book.id);
    await reload();
  };
  const move = async (sid: string, dir: -1 | 1): Promise<void> => { await repo.moveInShelf(db, sid, book.id, dir); await reload(); };

  return (
    <Modal visible animationType="slide" onRequestClose={props.onClose} transparent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: t.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '92%' }}>
          <ScrollView contentContainerStyle={{ padding: 18 }} keyboardShouldPersistTaps="handled">
            <H size={22}>Book details</H>
            <Text style={{ color: t.textMuted, marginBottom: 10 }}>{book.format.toUpperCase()} · stored privately in this app</Text>
            {book.format === 'epub' ? (
              <Btn
                label={(() => {
                  const pr = progress.find(x => x.bookId === book.id);
                  return pr && pr.percentage > 0 ? `Continue reading (${Math.round(pr.percentage * 100)}%)` : 'Start reading';
                })()}
                onPress={() => { props.onClose(); openReader(book); }} style={{ marginBottom: 14 }} />
            ) : (
              <Text style={{ color: t.textMuted, marginBottom: 14 }}>PDF reading is coming in the next update. The file is safely stored in your library.</Text>
            )}
            {book.status === 'finished' && (
              <Btn label="Memory card" kind="ghost" onPress={() => { props.onClose(); openCard(book.id); }} style={{ marginBottom: 14 }} />
            )}
            <Field label="Title" value={book.title} onChangeText={x => set({ title: x })} />
            <Field label="Author" value={book.author} onChangeText={x => set({ author: x })} />
            <Field label="Pages (helps length-based suggestions)" value={pages} onChangeText={setPages} keyboardType="number-pad" />

            <Label>STATUS</Label>
            <ChipRow>
              {(Object.keys(STATUS_LABEL) as BookStatus[]).map(s => (
                <Chip key={s} label={STATUS_LABEL[s]} on={book.status === s} onPress={() => set({ status: s })} />
              ))}
            </ChipRow>

            <Label>YOUR RATING</Label>
            <Stars value={book.rating} onChange={v => set({ rating: v })} />
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <Chip label={book.favourite ? '♥ Favourite' : '♡ Mark as favourite'} on={book.favourite} onPress={() => set({ favourite: !book.favourite })} />
            </View>

            <Label>GENRES</Label>
            <ChipRow>{GENRES.map(g => <Chip key={g} label={g} on={book.genres.includes(g)} onPress={() => set({ genres: toggle(book.genres, g) })} />)}</ChipRow>
            <Label>MOODS THIS BOOK FITS</Label>
            <ChipRow>{MOODS.map(m => <Chip key={m} label={m} on={book.moods.includes(m)} onPress={() => set({ moods: toggle(book.moods, m) })} />)}</ChipRow>
            <Field label="Tags (comma separated)" value={tags} onChangeText={setTags} autoCapitalize="none" />

            <Label>CUSTOM SHELVES</Label>
            {shelves.length === 0 ? (
              <Text style={{ color: t.textMuted }}>No custom shelves yet. Create one from the Library screen.</Text>
            ) : shelves.map(s => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <Chip label={s.name} on={inShelf(s.id)} onPress={() => toggleShelf(s.id)} />
                {inShelf(s.id) && (
                  <>
                    <Btn label="◀" kind="ghost" onPress={() => move(s.id, -1)} style={{ minWidth: 44, paddingHorizontal: 8, marginRight: 6, marginBottom: 8 }} />
                    <Btn label="▶" kind="ghost" onPress={() => move(s.id, 1)} style={{ minWidth: 44, paddingHorizontal: 8, marginBottom: 8 }} />
                  </>
                )}
              </View>
            ))}

            <View style={{ flexDirection: 'row', marginTop: 18 }}>
              <Btn label="Cancel" kind="ghost" onPress={props.onClose} style={{ flex: 1, marginRight: 8 }} />
              <Btn label="Save" onPress={save} style={{ flex: 1 }} />
            </View>
            <Btn label="Delete book" kind="danger" onPress={remove} style={{ marginTop: 12 }} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
