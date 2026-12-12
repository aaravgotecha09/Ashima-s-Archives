import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import * as repo from '../db/repo';
import { Book, BookStatus, GENRES, MOODS, STATUS_LABEL } from '../domain/types';
import { applyPage, findDuplicate, HARD_COPY_LABEL, normalizeIsbn, percentLabel, progressOf, validateDraft } from '../domain/physical';
import { CoverArt } from './CoverArt';
import { CoverCreator } from './CoverCreator';
import { Btn, Chip, ChipRow, Field, H, Label, Stars } from './ui';

const toggle = (a: string[], v: string): string[] => (a.includes(v) ? a.filter(x => x !== v) : [...a, v]);
const splitTags = (s: string): string[] =>
  Array.from(new Set(s.split(',').map(x => x.trim()).filter(Boolean)));

export function BookDetail(props: { book: Book | null; onClose: () => void }): React.JSX.Element {
  const { theme: t, db, books, shelves, shelfBooks, reload, openReader, openCard, progress } = useStore();
  const [b, setB] = useState<Book | null>(props.book);
  const [tags, setTags] = useState('');
  const [pages, setPages] = useState('');
  const [designing, setDesigning] = useState(false);
  const [ph, setPh] = useState({ isbn: '', publisher: '', year: '', current: '' }); // hard-copy text fields

  useEffect(() => {
    setB(props.book);
    setTags(props.book?.tags.join(', ') ?? '');
    setPages(props.book?.pages != null ? String(props.book.pages) : '');
    setPh({
      isbn: props.book?.isbn ?? '', publisher: props.book?.publisher ?? '',
      year: props.book?.pubYear != null ? String(props.book.pubYear) : '',
      current: props.book?.currentPage != null ? String(props.book.currentPage) : '',
    });
    // Only reset when a different book is opened, so a data reload (e.g. toggling a shelf)
    // does not wipe unsaved edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.book?.id]);

  if (!b) return <Modal visible={false} />;
  const book = b;
  const set = (p: Partial<Book>): void => setB({ ...book, ...p });

  const physical = book.format === 'physical';

  const save = async (): Promise<void> => {
    const n = parseInt(pages, 10);
    let next: Book = {
      ...book, tags: splitTags(tags), pages: Number.isFinite(n) && n > 0 ? n : null,
      lastReadAt: book.status === 'reading' ? Date.now() : book.lastReadAt,
    };
    if (physical) {
      const problem = validateDraft({ title: book.title, author: book.author, isbn: ph.isbn, publisher: ph.publisher, year: ph.year, pages, currentPage: ph.current });
      if (problem) { Alert.alert('Please check the details', problem); return; }
      const dup = findDuplicate(books, { isbn: ph.isbn, title: book.title, author: book.author }, book.id);
      if (dup?.reason === 'isbn') { Alert.alert('ISBN already in your library', `"${dup.book.title}" already has this ISBN.`); return; }
      next = { ...next, isbn: normalizeIsbn(ph.isbn), publisher: ph.publisher.trim(), pubYear: ph.year.trim() ? Number(ph.year) : null };
    }
    try {
      await repo.updateBook(db, next);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
      return;
    }
    await reload();
    props.onClose();
  };

  const onCurrentPage = (x: string): void => {
    setPh({ ...ph, current: x });
    const n = x.trim() === '' ? null : Number(x);
    if (n === null || (Number.isFinite(n) && n >= 0)) setB(applyPage(book, n));
  };
  const onTotalPages = (x: string): void => {
    setPages(x);
    const n = parseInt(x, 10);
    set({ pages: Number.isFinite(n) && n > 0 ? n : null });
  };

  const remove = (): void => {
    Alert.alert('Delete this book?', physical
      ? `"${book.title}" will be removed from your library, along with its shelf placements, notes and highlights. This cannot be undone.`
      : `"${book.title}" will be removed from your library and its copy deleted from this app. This cannot be undone.`, [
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
            <Text style={{ color: t.textMuted, marginBottom: physical ? 2 : 10 }}>
              {physical ? 'HARD COPY · owned · no file needed' : `${book.format.toUpperCase()} · stored privately in this app`}
            </Text>
            {physical && <Text style={{ color: t.accent, marginBottom: 10 }}>{`🎁 ${HARD_COPY_LABEL}`}</Text>}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <CoverArt book={book} width={72} />
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={{ color: t.textMuted, marginBottom: 8 }}>{book.cover ? 'Your custom cover. The spine on your shelf matches it.' : 'Automatic cover. Design your own if this book has none.'}</Text>
                <Btn label="Design cover" kind="ghost" onPress={() => setDesigning(true)} />
              </View>
            </View>
            <CoverCreator book={book} visible={designing} onClose={() => setDesigning(false)} onApply={c => set({ cover: c })} />
            {physical ? null : book.format === 'epub' ? (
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
            {physical && (
              <>
                <Field label="ISBN" value={ph.isbn} onChangeText={x => setPh({ ...ph, isbn: x })} autoCapitalize="characters" />
                <Field label="Publisher" value={ph.publisher} onChangeText={x => setPh({ ...ph, publisher: x })} />
                <Field label="Publication year" value={ph.year} onChangeText={x => setPh({ ...ph, year: x })} keyboardType="number-pad" />
              </>
            )}
            <Field label={physical ? 'Total pages' : 'Pages (helps length-based suggestions)'} value={pages} onChangeText={onTotalPages} keyboardType="number-pad" />
            {physical && (
              <>
                <Field label="Current page" value={ph.current} onChangeText={onCurrentPage} keyboardType="number-pad" />
                <Text accessibilityLabel="Reading progress" style={{ color: t.accent, marginBottom: 12 }}>
                  {book.pages && book.currentPage != null ? `${percentLabel(progressOf(book, []))} read · page ${book.currentPage} of ${book.pages}` : 'Enter the current and total pages to see your progress.'}
                </Text>
              </>
            )}

            <Label>STATUS</Label>
            <ChipRow>
              {(Object.keys(STATUS_LABEL) as BookStatus[]).map(s => (
                <Chip key={s} label={physical && s === 'tbr' ? 'Not started' : STATUS_LABEL[s]} on={book.status === s} onPress={() => set({ status: s })} />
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
            {physical && (
              <>
                <Field label="Description" value={book.description} onChangeText={x => set({ description: x })} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
                <Field label="Personal notes" value={book.notes} onChangeText={x => set({ notes: x })} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
              </>
            )}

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
