import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { useStats } from '../app/useStats';
import { BookDetail } from '../components/BookDetail';
import { CoverArt } from '../components/CoverArt';
import { PhysicalBookForm } from '../components/PhysicalBookForm';
import { Lamp } from '../components/Lamp';
import { CoverWall, ListView } from '../components/LibraryViews';
import { GridView, ShelfRow } from '../components/ShelfRow';
import { ShelfManager } from '../components/ShelfManager';
import { Btn, Chip, ChipRow, Empty } from '../components/ui';
import * as repo from '../db/repo';
import { hasStructure, matchIntent, parseIntent } from '../domain/intent';
import { HARD_COPY_LABEL, progressOf } from '../domain/physical';
import { buildShelves } from '../domain/shelves';
import { type AppSettings, type Book, STATUS_LABEL } from '../domain/types';
import { DECORATIONS } from '../gamification/engine';
import { importBooks } from '../import/importBooks';

const LAYOUTS: { key: AppSettings['layout']; label: string }[] = [
  { key: 'shelf', label: 'Shelves' }, { key: 'grid', label: 'Grid' }, { key: 'list', label: 'List' }, { key: 'wall', label: 'Covers' },
];

export function LibraryScreen(): React.JSX.Element {
  const { theme: t, db, books, shelves, shelfBooks, settings, progress, reload, openReader } = useStore();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Book | null>(null);
  const [preview, setPreview] = useState<Book | null>(null);
  const [manage, setManage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const { level, streak } = useStats();
  const decor = DECORATIONS.filter(d => level.level >= d.level);

  const intent = useMemo(() => parseIntent(query), [query]);
  const structured = hasStructure(intent);
  const pool = useMemo(() => (structured ? matchIntent(books, intent) : books), [structured, books, intent]);
  const views = useMemo(
    () => buildShelves(pool, shelves, shelfBooks, structured ? '' : query), [pool, shelves, shelfBooks, structured, query]);
  const visibleBooks = useMemo(() => books.filter(b => views.some(v => v.books.some(x => x.id === b.id))), [books, views]);
  const reading = books.filter(b => b.status === 'reading');
  const current = open ? books.find(b => b.id === open.id) ?? null : null;
  const prev = preview ? books.find(b => b.id === preview.id) ?? null : null;
  const prevPct = prev ? progressOf(prev, progress) : 0;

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

  const setLayout = async (k: AppSettings['layout']): Promise<void> => { await repo.setSetting(db, 'layout', k); await reload(); };
  const inShelf = (sid: string, bid: string): boolean => shelfBooks.some(x => x.shelfId === sid && x.bookId === bid);
  const toggleShelf = async (sid: string, bid: string): Promise<void> => {
    if (inShelf(sid, bid)) await repo.removeFromShelf(db, sid, bid); else await repo.addToShelf(db, sid, bid);
    await reload();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, overflow: 'hidden' }}>
        <Lamp />
        <Text style={{ color: t.text, fontFamily: 'serif', fontSize: 28, fontWeight: '700' }}>Ashima's Archive</Text>
        <Text style={{ color: t.textMuted, marginBottom: 6 }}>
          {books.length === 0 ? 'Your private library' : `${books.length} book${books.length > 1 ? 's' : ''} · ${reading.length} reading`}
          {streak.current > 0 ? `  ·  🔥 ${streak.current}-day streak` : ''}
        </Text>
        {decor.length > 0 && (
          <Text accessibilityLabel={`Library decorations: ${decor.map(d => d.name).join(', ')}`} style={{ fontSize: 22, marginBottom: 8 }}>
            {decor.map(d => d.emoji).join('  ')}
          </Text>
        )}
        <TextInput
          accessibilityLabel="Search your library" value={query} onChangeText={setQuery}
          placeholder="Try “blue romance”, “unread fantasy”, “my favourites”…" placeholderTextColor={t.textMuted}
          style={{ color: t.text, backgroundColor: t.panelAlt, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, borderWidth: 1, borderColor: t.woodDark }} />
        {structured && <Text style={{ color: t.accent, fontSize: 12, marginTop: 4 }}>{`Showing: ${intent.understood.join(' · ')}${intent.rest.length ? ` · “${intent.rest.join(' ')}”` : ''}`}</Text>}
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          <ChipRow>
            {LAYOUTS.map(l => <Chip key={l.key} label={l.label} on={settings.layout === l.key} onPress={() => setLayout(l.key)} />)}
          </ChipRow>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Btn label={busy ? 'Importing…' : '＋ Import EPUB / PDF'} onPress={doImport} disabled={busy} style={{ flex: 1, marginRight: 8 }} />
          <Btn label="Shelves" kind="ghost" onPress={() => setManage(true)} />
        </View>
        <Btn label="📖 Add Physical Book" kind="ghost" onPress={() => setAdding(true)} style={{ marginTop: 8 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: prev ? 260 : 32 }} keyboardShouldPersistTaps="handled">
        {books.length === 0 ? (
          <Empty title="Your shelves are empty" body="Import an EPUB or PDF from your phone, or add a book you own in hard copy. Nothing leaves your device.">
            <Btn label="Import your first book" onPress={doImport} style={{ marginBottom: 8 }} />
            <Btn label="Add a hard-copy book" kind="ghost" onPress={() => setAdding(true)} />
          </Empty>
        ) : views.length === 0 || (settings.layout !== 'shelf' && visibleBooks.length === 0) ? (
          <Empty title="Nothing matches" body={`No books match "${query}".`} />
        ) : settings.layout === 'grid' ? (
          <GridView books={visibleBooks} onOpen={setOpen} onPreview={setPreview} />
        ) : settings.layout === 'list' ? (
          <ListView books={visibleBooks} onOpen={setOpen} onPreview={setPreview} />
        ) : settings.layout === 'wall' ? (
          <CoverWall books={visibleBooks} onOpen={setOpen} onPreview={setPreview} />
        ) : (
          views.map(v => <ShelfRow key={v.id} shelf={v} onOpen={setOpen} onPreview={setPreview} />)
        )}
      </ScrollView>

      {prev && (
        <View style={{ position: 'absolute', left: 8, right: 8, bottom: 8, backgroundColor: t.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: t.accent, elevation: 12 }}>
          <View style={{ flexDirection: 'row' }}>
            <CoverArt book={prev} width={64} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text numberOfLines={2} style={{ color: t.text, fontFamily: 'serif', fontSize: 17, fontWeight: '700' }}>{prev.title}</Text>
              {!!prev.author && <Text numberOfLines={1} style={{ color: t.textMuted }}>{prev.author}</Text>}
              <Text style={{ color: t.accent, marginTop: 4 }}>{prev.rating ? '★'.repeat(prev.rating) + '☆'.repeat(5 - prev.rating) : 'Not rated'}</Text>
              <Text style={{ color: t.textMuted, fontSize: 12 }}>{`${prev.format === 'physical' && prev.status === 'tbr' ? 'Not started' : STATUS_LABEL[prev.status]}${prevPct > 0 ? ` · ${Math.round(prevPct * 100)}% read` : ''}`}</Text>
              {prev.format === 'physical' && <Text style={{ color: t.accent, fontSize: 12, marginTop: 2 }}>{`🎁 ${HARD_COPY_LABEL}`}</Text>}
            </View>
          </View>
          {shelves.length > 0 && (
            <View style={{ marginTop: 8 }}>
              <Text style={{ color: t.textMuted, fontSize: 12, marginBottom: 4 }}>Add to a shelf:</Text>
              <ChipRow>{shelves.map(s => <Chip key={s.id} label={s.name} on={inShelf(s.id, prev.id)} onPress={() => toggleShelf(s.id, prev.id)} />)}</ChipRow>
            </View>
          )}
          <View style={{ flexDirection: 'row', marginTop: 4 }}>
            <Btn label="Close" kind="ghost" onPress={() => setPreview(null)} style={{ marginRight: 8 }} />
            <Btn label="Details" kind="ghost" onPress={() => { setOpen(prev); setPreview(null); }} style={{ flex: 1, marginRight: 8 }} />
            {prev.format === 'epub' && <Btn label="Read" onPress={() => { const b = prev; setPreview(null); openReader(b); }} style={{ flex: 1 }} />}
          </View>
        </View>
      )}

      <BookDetail book={current} onClose={() => setOpen(null)} />
      <PhysicalBookForm visible={adding} onClose={() => setAdding(false)} onOpenExisting={b => setOpen(b)} />
      <ShelfManager visible={manage} onClose={() => setManage(false)} />
    </View>
  );
}
