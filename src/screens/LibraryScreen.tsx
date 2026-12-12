import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { useStats } from '../app/useStats';
import { DECORATIONS } from '../gamification/engine';
import { BookDetail } from '../components/BookDetail';
import { Lamp } from '../components/Lamp';
import { GridView, ShelfRow } from '../components/ShelfRow';
import { ShelfManager } from '../components/ShelfManager';
import { Btn, Empty } from '../components/ui';
import { setSetting } from '../db/repo';
import { buildShelves } from '../domain/shelves';
import type { Book } from '../domain/types';
import { importBooks } from '../import/importBooks';

export function LibraryScreen(): React.JSX.Element {
  const { theme: t, db, books, shelves, shelfBooks, settings, reload } = useStore();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Book | null>(null);
  const [manage, setManage] = useState(false);
  const [busy, setBusy] = useState(false);
  const { level, streak } = useStats();
  const decor = DECORATIONS.filter(d => level.level >= d.level);

  const views = useMemo(() => buildShelves(books, shelves, shelfBooks, query), [books, shelves, shelfBooks, query]);
  const reading = books.filter(b => b.status === 'reading');
  // keep the open sheet in sync with saved data (e.g. after shelf changes)
  const current = open ? books.find(b => b.id === open.id) ?? null : null;

  const doImport = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await importBooks(db, books.map(b => b.title));
      await reload();
      if (r.cancelled) return;
      const lines = [
        r.added.length ? `Added ${r.added.length} book${r.added.length > 1 ? 's' : ''}.` : 'No new books were added.',
        r.skipped.length ? `Skipped ${r.skipped.length} (not EPUB/PDF, or already in your library): ${r.skipped.join(', ')}` : '',
        r.failed.length ? `Could not copy ${r.failed.length}: ${r.failed.join(', ')}` : '',
      ].filter(Boolean);
      Alert.alert('Import finished', lines.join('\n\n'));
    } catch (e) {
      Alert.alert('Import failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleLayout = async (): Promise<void> => {
    await setSetting(db, 'layout', settings.layout === 'shelf' ? 'grid' : 'shelf');
    await reload();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, overflow: 'hidden' }}>
        <Lamp />
        <Text style={{ color: t.text, fontFamily: 'serif', fontSize: 28, fontWeight: '700' }}>Ashima's Archive</Text>
        <Text style={{ color: t.textMuted, marginBottom: 10 }}>
          {books.length === 0 ? 'Your private library' : `${books.length} book${books.length > 1 ? 's' : ''} · ${reading.length} reading`}
          {streak.current > 0 ? `  ·  🔥 ${streak.current}-day streak` : ''}
        </Text>
        {decor.length > 0 && (
          <Text accessibilityLabel={`Library decorations: ${decor.map(d => d.name).join(', ')}`} style={{ fontSize: 22, marginBottom: 8 }}>
            {decor.map(d => d.emoji).join('  ')}
          </Text>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TextInput
            accessibilityLabel="Search your library" value={query} onChangeText={setQuery}
            placeholder="Search title, author, genre…" placeholderTextColor={t.textMuted}
            style={{ flex: 1, color: t.text, backgroundColor: t.panelAlt, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, borderWidth: 1, borderColor: t.woodDark }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Switch between shelf and grid layout" onPress={toggleLayout}
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 6 }}>
            <Text style={{ color: t.accent, fontSize: 20 }}>{settings.layout === 'shelf' ? '▦' : '☰'}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 10 }}>
          <Btn label={busy ? 'Importing…' : '＋ Import EPUB / PDF'} onPress={doImport} disabled={busy} style={{ flex: 1, marginRight: 8 }} />
          <Btn label="Shelves" kind="ghost" onPress={() => setManage(true)} />
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        {books.length === 0 ? (
          <Empty title="Your shelves are empty" body="Import an EPUB or PDF from your phone. Files are copied into this app and never leave your device.">
            <Btn label="Import your first book" onPress={doImport} />
          </Empty>
        ) : views.length === 0 ? (
          <Empty title="Nothing matches" body={`No books match "${query}".`} />
        ) : settings.layout === 'grid' ? (
          <GridView books={books.filter(b => views.some(v => v.books.includes(b)))} onOpen={setOpen} />
        ) : (
          views.map(v => <ShelfRow key={v.id} shelf={v} onOpen={setOpen} />)
        )}
      </ScrollView>

      <BookDetail book={current} onClose={() => setOpen(null)} />
      <ShelfManager visible={manage} onClose={() => setManage(false)} />
    </View>
  );
}
