import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';
import { useStore } from '../app/AppContext';
import * as repo from '../db/repo';
import {
  Book, Bookmark, FONT_MAX, FONT_MIN, Highlight, HIGHLIGHT_COLOURS, HighlightColour, LINE_MAX, LINE_MIN, MARGIN_MAX,
  MARGIN_MIN, ReaderFont, ReaderTheme,
} from '../domain/types';
import { readFileBase64 } from '../reader/files';
import { READER_HTML } from '../reader/generated/readerHtml';
import { chunkString, parseFromWeb, toWebScript, type ToWeb, type TocItem } from '../reader/protocol';
import { READER_COLOURS } from '../reader/readerTheme';
import { formatDuration } from '../domain/stats';

const OPEN_TIMEOUT_MS = 40000;
type Panel = null | 'toc' | 'settings' | 'notes';

type Colours = (typeof READER_COLOURS)['light'];

function Bar(p: { children: React.ReactNode; top?: boolean; c: Colours; insets: { top: number; bottom: number } }): React.JSX.Element {
  return (
    <View style={{
      position: 'absolute', left: 0, right: 0, [p.top ? 'top' : 'bottom']: 0, backgroundColor: p.c.bar,
      paddingTop: p.top ? p.insets.top + 6 : 8, paddingBottom: p.top ? 8 : p.insets.bottom + 8, paddingHorizontal: 12,
    }}>{p.children}</View>
  );
}

function TxtBtn(p: { label: string; onPress: () => void; a11y?: string; c: Colours }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={p.a11y ?? p.label} onPress={p.onPress}
      style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}>
      <Text style={{ color: p.c.fg, fontSize: 15 }}>{p.label}</Text>
    </Pressable>
  );
}

export function ReaderScreen(props: { book: Book; onClose: () => void }): React.JSX.Element {
  const { book } = props;
  const { db, settings, progress, bookmarks: allBm, highlights: allHl, reload, openCard } = useStore();
  const insets = useSafeAreaInsets();
  const web = useRef<WebView<object>>(null);
  const saved = useMemo(() => progress.find(p => p.bookId === book.id) ?? null, [progress, book.id]);

  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [pct, setPct] = useState(saved?.percentage ?? 0);
  const [chapter, setChapter] = useState(saved?.chapter ?? '');
  const [cfi, setCfi] = useState<string | null>(saved?.locator ?? null);
  const [sel, setSel] = useState<{ cfi: string; text: string } | null>(null);
  const [bms, setBms] = useState<Bookmark[]>(() => allBm.filter(b => b.bookId === book.id));
  const [hls, setHls] = useState<Highlight[]>(() => allHl.filter(h => h.bookId === book.id));
  const [noteFor, setNoteFor] = useState<{ id: string; text: string } | null>(null);
  const [theme, setTheme] = useState<ReaderTheme>(settings.readerTheme);
  const [fontSize, setFontSize] = useState(settings.readerFontSize);
  const [font, setFont] = useState<ReaderFont>(settings.readerFont);
  const [lineH, setLineH] = useState(settings.readerLineHeight);
  const [margin, setMargin] = useState(settings.readerMargin);
  const [elapsed, setElapsed] = useState(0);
  const session = useRef<{ id: string; startedAt: number } | null>(null);

  const live = useRef({ cfi: saved?.locator ?? null as string | null, pct: saved?.percentage ?? 0, chapter: saved?.chapter ?? '', atEnd: false, locs: false });
  const rendered = useRef(false);
  const tocRef = useRef<TocItem[]>([]);
  const c = READER_COLOURS[theme];

  const send = useCallback((m: ToWeb) => web.current?.injectJavaScript(toWebScript(m)), []);

  const fail = useCallback((msg: string) => { setError(msg); setPhase('error'); }, []);

  // Mark as "reading" the first time a to-be-read / paused book is opened.
  useEffect(() => {
    if (book.status === 'tbr' || book.status === 'paused') {
      repo.updateBook(db, { ...book, status: 'reading', lastReadAt: Date.now() }).catch(() => {});
    } else {
      repo.updateBook(db, { ...book, lastReadAt: Date.now() }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reading session: one row per time the reader is open, refreshed every 30 s so a killed app loses little.
  useEffect(() => {
    let alive = true;
    const startedAt = Date.now();
    repo.startSession(db, book.id, startedAt).then(id => { if (alive) session.current = { id, startedAt }; });
    const t = setInterval(() => {
      const cur = session.current;
      if (cur) { repo.touchSession(db, cur.id).catch(() => {}); setElapsed(Math.round((Date.now() - cur.startedAt) / 1000)); }
    }, 30000);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Give up if the page never finishes rendering (e.g. truncated file).
  useEffect(() => {
    const t = setTimeout(() => { if (!rendered.current) fail('The book took too long to open. The file may be damaged.'); }, OPEN_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [fail]);

  const startOpen = useCallback(async () => {
    try {
      if (!book.filePath) throw new Error('This book has no file to open.');
      const b64 = await readFileBase64(book.filePath);
      for (const part of chunkString(b64, 200000)) send({ type: 'chunk', data: part });
      send({ type: 'settings', theme, fontSize, fontFamily: font, lineHeight: lineH, margin });
      send({ type: 'open', cfi: live.current.cfi, highlights: hls.map(h => ({ id: h.id, cfi: h.locator, colour: h.colour })) });
    } catch (e) {
      fail(`Could not read the book file: ${e instanceof Error ? e.message : String(e)}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.filePath, send, fail]);

  const chapterFor = (href: string): string => {
    const base = href.split('#')[0];
    const hit = tocRef.current.find(t => { const h = t.href.split('#')[0]; return h === base || h.endsWith(base) || base.endsWith(h); });
    return hit?.label ?? live.current.chapter;
  };

  const onMessage = (ev: WebViewMessageEvent): void => {
    const m = parseFromWeb(ev.nativeEvent.data);
    if (!m) return;
    switch (m.type) {
      case 'ready': startOpen(); break;
      case 'rendered': rendered.current = true; setPhase('ready'); break;
      case 'toc': tocRef.current = m.items; setToc(m.items); break;
      case 'meta':
        if (m.author && !book.author.trim()) repo.updateBook(db, { ...book, author: m.author, status: book.status === 'tbr' || book.status === 'paused' ? 'reading' : book.status }).catch(() => {});
        break;
      case 'relocated': {
        // Until page locations are generated the page reports 0%, so keep the last known percentage.
        const p = m.locationsReady ? m.percentage : live.current.pct;
        const ch = chapterFor(m.href);
        live.current = { cfi: m.cfi, pct: p, chapter: ch, atEnd: m.atEnd, locs: m.locationsReady };
        setCfi(m.cfi); setPct(p); setChapter(ch);
        repo.saveProgress(db, book.id, m.cfi, p, ch).catch(() => {});
        break;
      }
      case 'selected': setSel({ cfi: m.cfi, text: m.text }); break;
      case 'highlightTap': {
        const h = hls.find(x => x.id === m.id);
        if (!h) break;
        Alert.alert('Highlight', h.note ? `${h.text}\n\nNote: ${h.note}` : h.text, [
          { text: h.note ? 'Edit note' : 'Add note', onPress: () => setNoteFor({ id: h.id, text: h.note ?? '' }) },
          { text: 'Delete highlight', style: 'destructive', onPress: () => removeHighlight(h) },
          { text: 'Close', style: 'cancel' },
        ]);
        break;
      }
      case 'tap': if (!sel) { setChrome(c0 => !c0); setPanel(null); } break;
      case 'error': if (!rendered.current) fail(m.message); break;
      default: break;
    }
  };

  const addHighlight = async (colour: HighlightColour, thenNote: boolean): Promise<void> => {
    if (!sel) return;
    const id = await repo.addHighlight(db, book.id, sel.cfi, sel.text, colour);
    const h: Highlight = { id, bookId: book.id, locator: sel.cfi, text: sel.text, colour, note: null, createdAt: Date.now() };
    setHls(a => [...a, h]);
    send({ type: 'addHighlight', id, cfi: sel.cfi, colour });
    send({ type: 'clearSelection' });
    setSel(null);
    if (thenNote) setNoteFor({ id, text: '' });
  };

  const removeHighlight = async (h: Highlight): Promise<void> => {
    await repo.deleteHighlight(db, h.id);
    setHls(a => a.filter(x => x.id !== h.id));
    send({ type: 'removeHighlight', id: h.id });
  };

  const saveNote = async (): Promise<void> => {
    if (!noteFor) return;
    await repo.setHighlightNote(db, noteFor.id, noteFor.text);
    const note = noteFor.text.trim() ? noteFor.text.trim() : null;
    setHls(a => a.map(h => (h.id === noteFor.id ? { ...h, note } : h)));
    setNoteFor(null);
  };

  const bookmarkedHere = !!cfi && bms.some(b => b.locator === cfi);
  const toggleBookmark = async (): Promise<void> => {
    if (!cfi) return;
    const existing = bms.find(b => b.locator === cfi);
    if (existing) {
      await repo.deleteBookmark(db, existing.id);
      setBms(a => a.filter(b => b.id !== existing.id));
    } else {
      const label = `${chapter || 'Bookmark'} · ${Math.round(pct * 100)}%`;
      const id = await repo.addBookmark(db, book.id, cfi, label);
      setBms(a => [...a, { id, bookId: book.id, locator: cfi, label, createdAt: Date.now() }]);
    }
  };

  const applyReaderSettings = async (p: { theme?: ReaderTheme; size?: number; font?: ReaderFont; line?: number; margin?: number }): Promise<void> => {
    const nt = p.theme ?? theme;
    const nf = Math.min(FONT_MAX, Math.max(FONT_MIN, p.size ?? fontSize));
    const nfont = p.font ?? font;
    const nl = Math.min(LINE_MAX, Math.max(LINE_MIN, p.line ?? lineH));
    const nm = Math.min(MARGIN_MAX, Math.max(MARGIN_MIN, p.margin ?? margin));
    setTheme(nt); setFontSize(nf); setFont(nfont); setLineH(nl); setMargin(nm);
    send({ type: 'settings', theme: nt, fontSize: nf, fontFamily: nfont, lineHeight: nl, margin: nm });
    await repo.setSetting(db, 'readerTheme', nt);
    await repo.setSetting(db, 'readerFontSize', nf);
    await repo.setSetting(db, 'readerFont', nfont);
    await repo.setSetting(db, 'readerLineHeight', nl);
    await repo.setSetting(db, 'readerMargin', nm);
  };

  const goto = (target: string): void => { send({ type: 'goto', target }); setPanel(null); setChrome(false); };

  const close = async (): Promise<void> => {
    const l = live.current;
    if (session.current) await repo.touchSession(db, session.current.id).catch(() => {});
    let justFinished = false;
    if (rendered.current && (l.atEnd || (l.locs && l.pct >= 0.97))) {
      const [fresh] = (await repo.listBooks(db)).filter(b => b.id === book.id);
      if (fresh && fresh.status !== 'finished') {
        await repo.updateBook(db, { ...fresh, status: 'finished' });
        justFinished = true;
      }
    }
    await reload();
    props.onClose();
    if (justFinished) openCard(book.id); // invite her to write the Memory Card
  };

  const requestClose = (): void => { if (noteFor) setNoteFor(null); else if (panel) setPanel(null); else close(); };

  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={requestClose}>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <WebView<object>
            ref={web} source={{ html: READER_HTML }} originWhitelist={['*']} javaScriptEnabled domStorageEnabled={false}
            allowFileAccess={false} setSupportMultipleWindows={false} overScrollMode="never" textZoom={100}
            onMessage={onMessage} onError={() => fail('The reader view failed to load.')}
            onShouldStartLoadWithRequest={r => r.url === 'about:blank' || r.url.startsWith('data:') || r.url.startsWith('blob:')}
            style={{ flex: 1, backgroundColor: c.bg }} />
        </View>

        {phase === 'loading' && (
          <View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: c.fg, fontFamily: 'serif', fontSize: 20 }}>Opening {book.title}…</Text>
            <Text style={{ color: c.muted, marginTop: 8 }}>Large books can take a few seconds</Text>
          </View>
        )}
        {phase === 'error' && (
          <View style={{ position: 'absolute', inset: 0, backgroundColor: c.bg, padding: 28, justifyContent: 'center' }}>
            <Text style={{ color: c.fg, fontFamily: 'serif', fontSize: 22, marginBottom: 10 }}>This book could not be opened</Text>
            <Text style={{ color: c.muted, marginBottom: 20 }}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={close} style={{ backgroundColor: c.accent, padding: 14, borderRadius: 10, alignItems: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '600' }}>Back to library</Text>
            </Pressable>
          </View>
        )}

        {phase === 'ready' && chrome && !sel && (
          <>
            <Bar c={c} insets={insets} top>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TxtBtn c={c} label="‹ Back" onPress={close} />
                <Text numberOfLines={1} style={{ flex: 1, color: c.fg, fontFamily: 'serif', textAlign: 'center' }}>{book.title}</Text>
                <TxtBtn c={c} label={bookmarkedHere ? '★' : '☆'} a11y={bookmarkedHere ? 'Remove bookmark' : 'Add bookmark'} onPress={toggleBookmark} />
              </View>
            </Bar>
            <Bar c={c} insets={insets}>
              <View style={{ height: 4, backgroundColor: c.bg, borderRadius: 2, marginBottom: 6 }}>
                <View style={{ height: 4, width: `${Math.round(pct * 100)}%`, backgroundColor: c.accent, borderRadius: 2 }} />
              </View>
              <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
                {Math.round(pct * 100)}%{chapter ? ` · ${chapter}` : ''} · {formatDuration(elapsed)} this session
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                <TxtBtn c={c} label="Contents" onPress={() => setPanel('toc')} />
                <TxtBtn c={c} label="Aa" a11y="Reading settings" onPress={() => setPanel('settings')} />
                <TxtBtn c={c} label={`Notes (${bms.length + hls.length})`} onPress={() => setPanel('notes')} />
              </View>
            </Bar>
          </>
        )}

        {sel && (
          <Bar c={c} insets={insets}>
            <Text numberOfLines={2} style={{ color: c.muted, fontSize: 12, marginBottom: 6 }}>“{sel.text}”</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }}>
              {(Object.keys(HIGHLIGHT_COLOURS) as HighlightColour[]).map(k => (
                <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Highlight ${k}`} onPress={() => addHighlight(k, false)}
                  style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: HIGHLIGHT_COLOURS[k], margin: 4 }} />
              ))}
              <TxtBtn c={c} label="＋ Note" onPress={() => addHighlight('amber', true)} />
              <TxtBtn c={c} label="Cancel" onPress={() => { send({ type: 'clearSelection' }); setSel(null); }} />
            </View>
          </Bar>
        )}

        {panel && (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '70%', backgroundColor: c.bar, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingBottom: insets.bottom }}>
            <ScrollView contentContainerStyle={{ padding: 16 }}>
              {panel === 'toc' && (
                <>
                  <Text style={{ color: c.fg, fontFamily: 'serif', fontSize: 20, marginBottom: 8 }}>Contents</Text>
                  {toc.length === 0 && <Text style={{ color: c.muted }}>This book has no table of contents.</Text>}
                  {toc.map((t, i) => (
                    <Pressable key={`${t.href}-${i}`} accessibilityRole="button" onPress={() => goto(t.href)} style={{ paddingVertical: 12, paddingLeft: t.depth * 16, minHeight: 44 }}>
                      <Text style={{ color: c.fg }}>{t.label || t.href}</Text>
                    </Pressable>
                  ))}
                </>
              )}
              {panel === 'settings' && (
                <>
                  <Text style={{ color: c.fg, fontFamily: 'serif', fontSize: 20, marginBottom: 12 }}>Reading settings</Text>
                  <Text style={{ color: c.muted, marginBottom: 6 }}>Page colour</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 }}>
                    {(['light', 'sepia', 'dark', 'amoled'] as ReaderTheme[]).map(k => (
                      <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: theme === k }} accessibilityLabel={`${k} theme`}
                        onPress={() => applyReaderSettings({ theme: k })}
                        style={{ minWidth: 76, minHeight: 48, marginRight: 8, marginBottom: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: READER_COLOURS[k].bg, borderWidth: 2, borderColor: theme === k ? c.accent : c.muted, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: READER_COLOURS[k].fg }}>{k === 'amoled' ? 'black' : k}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={{ color: c.muted, marginBottom: 6 }}>Font</Text>
                  <View style={{ flexDirection: 'row', marginBottom: 12 }}>
                    {([['serif', 'Serif', 'serif'], ['sans', 'Sans', 'sans-serif'], ['mono', 'Mono', 'monospace']] as [ReaderFont, string, string][]).map(([k, label, fam]) => (
                      <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: font === k }} accessibilityLabel={`${label} font`}
                        onPress={() => applyReaderSettings({ font: k })}
                        style={{ flex: 1, minHeight: 48, marginRight: 8, borderRadius: 10, borderWidth: 2, borderColor: font === k ? c.accent : c.muted, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.fg, fontFamily: fam }}>{label}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {([
                    ['Text size', `${fontSize}%`, 'text size', () => applyReaderSettings({ size: fontSize - 10 }), () => applyReaderSettings({ size: fontSize + 10 })],
                    ['Line spacing', `${(lineH / 100).toFixed(1)}`, 'line spacing', () => applyReaderSettings({ line: lineH - 10 }), () => applyReaderSettings({ line: lineH + 10 })],
                    ['Side margins', `${margin} px`, 'margins', () => applyReaderSettings({ margin: margin - 8 }), () => applyReaderSettings({ margin: margin + 8 })],
                  ] as [string, string, string, () => void, () => void][]).map(([label, val, a11y, dec, inc]) => (
                    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                      <Text style={{ color: c.muted, flex: 1 }}>{label}: {val}</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${a11y}`} onPress={dec}
                        style={{ width: 64, minHeight: 48, marginRight: 8, borderRadius: 10, borderWidth: 1, borderColor: c.muted, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.fg, fontSize: 20 }}>−</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${a11y}`} onPress={inc}
                        style={{ width: 64, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: c.muted, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.fg, fontSize: 20 }}>＋</Text>
                      </Pressable>
                    </View>
                  ))}
                </>
              )}
              {panel === 'notes' && (
                <>
                  <Text style={{ color: c.fg, fontFamily: 'serif', fontSize: 20, marginBottom: 8 }}>Bookmarks</Text>
                  {bms.length === 0 && <Text style={{ color: c.muted }}>No bookmarks. Tap ☆ at the top while reading.</Text>}
                  {bms.map(b => (
                    <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
                      <Pressable accessibilityRole="button" style={{ flex: 1 }} onPress={() => goto(b.locator)}><Text style={{ color: c.fg }}>{b.label}</Text></Pressable>
                      <TxtBtn c={c} label="Delete" onPress={async () => { await repo.deleteBookmark(db, b.id); setBms(a => a.filter(x => x.id !== b.id)); }} />
                    </View>
                  ))}
                  <Text style={{ color: c.fg, fontFamily: 'serif', fontSize: 20, marginTop: 18, marginBottom: 8 }}>Highlights</Text>
                  {hls.length === 0 && <Text style={{ color: c.muted }}>No highlights. Press and hold a word, then drag to select text.</Text>}
                  {hls.map(h => (
                    <View key={h.id} style={{ marginBottom: 14, borderLeftWidth: 4, borderLeftColor: HIGHLIGHT_COLOURS[h.colour], paddingLeft: 10 }}>
                      <Pressable accessibilityRole="button" onPress={() => goto(h.locator)}><Text style={{ color: c.fg }}>{h.text}</Text></Pressable>
                      {!!h.note && <Text style={{ color: c.accent, marginTop: 4 }}>Note: {h.note}</Text>}
                      <View style={{ flexDirection: 'row' }}>
                        <TxtBtn c={c} label={h.note ? 'Edit note' : 'Add note'} onPress={() => setNoteFor({ id: h.id, text: h.note ?? '' })} />
                        <TxtBtn c={c} label="Delete" onPress={() => removeHighlight(h)} />
                      </View>
                    </View>
                  ))}
                </>
              )}
              <Pressable accessibilityRole="button" onPress={() => setPanel(null)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 8 }}>
                <Text style={{ color: c.muted }}>Close</Text>
              </Pressable>
            </ScrollView>
          </View>
        )}

        {noteFor && (
          <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 }}>
            <View style={{ backgroundColor: c.bar, borderRadius: 16, padding: 16 }}>
              <Text style={{ color: c.fg, fontFamily: 'serif', fontSize: 18, marginBottom: 8 }}>Note</Text>
              <TextInput
                accessibilityLabel="Note text" autoFocus multiline value={noteFor.text} onChangeText={x => setNoteFor({ ...noteFor, text: x })}
                placeholder="Write a note…" placeholderTextColor={c.muted}
                style={{ color: c.fg, backgroundColor: c.bg, borderRadius: 10, minHeight: 100, padding: 10, textAlignVertical: 'top' }} />
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10 }}>
                <TxtBtn c={c} label="Cancel" onPress={() => setNoteFor(null)} />
                <TxtBtn c={c} label="Save" onPress={saveNote} />
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}
