import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import * as repo from '../db/repo';
import { findDuplicate, HARD_COPY_LABEL, validateDraft, type DuplicateHit } from '../domain/physical';
import { type CoverDesign } from '../domain/cover';
import { type Book, type BookStatus, GENRES } from '../domain/types';
import { CoverArt } from './CoverArt';
import { CoverCreator } from './CoverCreator';
import { Btn, Chip, ChipRow, Field, H, Label } from './ui';

const toggle = (a: string[], v: string): string[] => (a.includes(v) ? a.filter(x => x !== v) : [...a, v]);
const STATUSES: { key: BookStatus; label: string }[] = [
  { key: 'tbr', label: 'Not started' }, { key: 'reading', label: 'Currently reading' }, { key: 'finished', label: 'Finished' },
];

/** Adds a book she owns in hard copy. No file needed. */
export function PhysicalBookForm(props: { visible: boolean; onClose: () => void; onOpenExisting: (b: Book) => void }): React.JSX.Element {
  const { theme: t, db, books, reload } = useStore();
  const empty = { title: '', author: '', isbn: '', publisher: '', year: '', pages: '', current: '', description: '', notes: '' };
  const [f, setF] = useState(empty);
  const [genres, setGenres] = useState<string[]>([]);
  const [status, setStatus] = useState<BookStatus>('tbr');
  const [fav, setFav] = useState(false);
  const [cover, setCover] = useState<CoverDesign | null>(null);
  const [designing, setDesigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<DuplicateHit | null>(null);
  const set = (p: Partial<typeof empty>): void => { setF({ ...f, ...p }); setError(null); setDup(null); };

  const reset = (): void => { setF(empty); setGenres([]); setStatus('tbr'); setFav(false); setCover(null); setError(null); setDup(null); };
  const close = (): void => { reset(); props.onClose(); };

  const create = async (): Promise<void> => {
    try {
      await repo.addPhysicalBook(db, {
        title: f.title, author: f.author, genres, isbn: f.isbn, publisher: f.publisher, pubYear: f.year.trim() ? Number(f.year) : null,
        pages: f.pages.trim() ? Number(f.pages) : null, currentPage: f.current.trim() ? Number(f.current) : null,
        description: f.description, notes: f.notes, status, cover, favourite: fav,
      });
      await reload();
      close();
    } catch (e) {
      setError(e instanceof Error && /UNIQUE/i.test(e.message) ? 'A book with this ISBN is already in your library.' : `Could not save: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const submit = async (): Promise<void> => {
    const problem = validateDraft({ title: f.title, author: f.author, isbn: f.isbn, publisher: f.publisher, year: f.year, pages: f.pages, currentPage: f.current });
    if (problem) { setError(problem); return; }
    const hit = findDuplicate(books, { isbn: f.isbn, title: f.title, author: f.author });
    if (hit) { setDup(hit); return; }
    await create();
  };

  const preview = { id: 'new-hard-copy', title: f.title || 'Your title', author: f.author, cover, format: 'physical' as const };

  return (
    <Modal visible={props.visible} animationType="slide" transparent onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: t.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '94%' }}>
          <ScrollView contentContainerStyle={{ padding: 18 }} keyboardShouldPersistTaps="handled">
            <H size={22}>Add Physical Book</H>
            <Text style={{ color: t.accent, marginBottom: 10 }}>{`🎁 ${HARD_COPY_LABEL}`}</Text>

            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <CoverArt book={preview} width={72} />
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={{ color: t.textMuted, marginBottom: 8 }}>{cover ? 'Your cover design.' : 'An automatic cover. Choose your own if you like.'}</Text>
                <Btn label="Choose or design cover" kind="ghost" onPress={() => setDesigning(true)} />
              </View>
            </View>
            <CoverCreator book={preview} visible={designing} onClose={() => setDesigning(false)} onApply={setCover} />

            <Field label="Title" value={f.title} onChangeText={x => set({ title: x })} />
            <Field label="Author" value={f.author} onChangeText={x => set({ author: x })} />
            <Label>GENRE</Label>
            <ChipRow>{GENRES.map(g => <Chip key={g} label={g} on={genres.includes(g)} onPress={() => setGenres(toggle(genres, g))} />)}</ChipRow>
            <Field label="ISBN (optional)" value={f.isbn} onChangeText={x => set({ isbn: x })} autoCapitalize="characters" />
            <Field label="Publisher (optional)" value={f.publisher} onChangeText={x => set({ publisher: x })} />
            <Field label="Publication year (optional)" value={f.year} onChangeText={x => set({ year: x })} keyboardType="number-pad" />
            <Field label="Total pages" value={f.pages} onChangeText={x => set({ pages: x })} keyboardType="number-pad" />

            <Label>WHERE ARE YOU WITH IT?</Label>
            <ChipRow>{STATUSES.map(s => <Chip key={s.key} label={s.label} on={status === s.key} onPress={() => setStatus(s.key)} />)}</ChipRow>
            {status !== 'tbr' && <Field label="Current page" value={f.current} onChangeText={x => set({ current: x })} keyboardType="number-pad" />}
            <View style={{ flexDirection: 'row', marginBottom: 8 }}>
              <Chip label={fav ? '♥ Favourite' : '♡ Mark as favourite'} on={fav} onPress={() => setFav(!fav)} />
            </View>

            <Field label="Description (optional)" value={f.description} onChangeText={x => set({ description: x })} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
            <Field label="Personal notes (optional)" value={f.notes} onChangeText={x => set({ notes: x })} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />

            {!!error && <Text accessibilityRole="alert" style={{ color: t.danger, marginBottom: 10 }}>{error}</Text>}

            {dup && (
              <View accessibilityLabel="Possible duplicate" style={{ borderWidth: 1, borderColor: t.accent, borderRadius: 12, padding: 12, marginBottom: 12, backgroundColor: t.panelAlt }}>
                <Text style={{ color: t.accent, fontWeight: '700', marginBottom: 4 }}>
                  {dup.reason === 'isbn' ? 'This ISBN is already in your library' : 'You may already have this book'}
                </Text>
                <Text style={{ color: t.text }}>{`${dup.book.title}${dup.book.author ? ' by ' + dup.book.author : ''} (${dup.book.format === 'physical' ? 'hard copy' : dup.book.format.toUpperCase()})`}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
                  <Btn label="Open existing" onPress={() => { const b = dup.book; close(); props.onOpenExisting(b); }} style={{ marginRight: 8, marginBottom: 8 }} />
                  {dup.reason === 'title-author' && <Btn label="Add anyway" kind="ghost" onPress={create} style={{ marginRight: 8, marginBottom: 8 }} />}
                  <Btn label="Keep editing" kind="ghost" onPress={() => setDup(null)} style={{ marginBottom: 8 }} />
                </View>
              </View>
            )}

            <View style={{ flexDirection: 'row', marginTop: 6 }}>
              <Btn label="Cancel" kind="ghost" onPress={close} style={{ flex: 1, marginRight: 8 }} />
              <Btn label="Add to my shelf" onPress={submit} style={{ flex: 1 }} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
