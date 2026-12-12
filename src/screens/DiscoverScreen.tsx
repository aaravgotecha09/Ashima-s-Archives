import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { BookDetail } from '../components/BookDetail';
import { Btn, Chip, ChipRow, Empty, Field, H, Label } from '../components/ui';
import { hasStructure, parseIntent, type Intent } from '../domain/intent';
import * as repo from '../db/repo';
import { HARD_COPY_LABEL } from '../domain/physical';
import { Book, FeedbackAction, MOODS } from '../domain/types';
import { Recommendation, recommend, similarTo, surpriseMe } from '../recommender/engine';

function RecCard(props: {
  r: Recommendation; onOpen: (b: Book) => void; onAct: (b: Book, a: FeedbackAction) => void;
}): React.JSX.Element {
  const { theme: t } = useStore();
  const { r, onOpen, onAct: act } = props;
  return (
    <View style={{ backgroundColor: t.panel, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: t.woodDark }}>
      <Text accessibilityRole="button" onPress={() => onOpen(r.book)} style={{ color: t.text, fontFamily: 'serif', fontSize: 18, fontWeight: '700' }}>{r.book.title}</Text>
      {!!r.book.author && <Text style={{ color: t.textMuted, marginBottom: 6 }}>{r.book.author}</Text>}
      {r.book.format === 'physical' && <Text style={{ color: t.accent, fontSize: 12, marginBottom: 4 }}>{`🎁 ${HARD_COPY_LABEL}`}</Text>}
      {r.reasons.map(x => <Text key={x} style={{ color: t.accent, fontSize: 13, marginTop: 2 }}>• {x}</Text>)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
        <Chip label="👍 Like" on={false} onPress={() => act(r.book, 'like')} />
        <Chip label="More like this" on={false} onPress={() => act(r.book, 'more_like_this')} />
        <Chip label="Already read" on={false} onPress={() => act(r.book, 'already_read')} />
        <Chip label="Not for me" on={false} danger onPress={() => act(r.book, 'not_for_me')} />
        <Chip label="Hide" on={false} onPress={() => act(r.book, 'hide')} />
      </View>
    </View>
  );
}

export function DiscoverScreen(): React.JSX.Element {
  const { theme: t, db, books, profile, feedback, reload } = useStore();
  const [mood, setMood] = useState<string | null>(null);
  const [ask, setAsk] = useState('');
  const [reread, setReread] = useState(false);
  const [asked, setAsked] = useState<{ intent: Intent; result: Recommendation[] } | null>(null);
  const [open, setOpen] = useState<Book | null>(null);
  const [extra, setExtra] = useState<{ title: string; items: Recommendation[] } | null>(null);

  const result = useMemo(
    () => recommend(books, profile, feedback, { mood, limit: 10, mode: reread ? 'reread' : 'new' }), [books, profile, feedback, mood, reread]);
  const current = open ? books.find(b => b.id === open.id) ?? null : null;

  const act = async (b: Book, action: FeedbackAction): Promise<void> => {
    await repo.addFeedback(db, b.id, action);
    if (action === 'already_read') await repo.updateBook(db, { ...b, status: 'finished' });
    if (action === 'more_like_this') {
      const sims = similarTo(b, books.filter(x => x.status !== 'finished'));
      setExtra({ title: `More like "${b.title}"`, items: sims });
    }
    await reload();
  };

  const runAsk = (): void => {
    const intent = parseIntent(ask);
    const usable = intent.moods.length > 0 || intent.genres.length > 0 || intent.length !== null;
    const tmp = { ...profile, favouriteGenres: [...profile.favouriteGenres, ...intent.genres], lengthPref: intent.length ?? profile.lengthPref };
    const found = usable ? recommend(books, tmp, feedback, { mood: intent.moods[0] ?? null, limit: 6 }).items : [];
    setAsked({ intent, result: found });
  };

  const surprise = (): void => {
    const r = surpriseMe(books, profile, feedback);
    if (!r) { Alert.alert('Nothing to pick', 'Add some unread books to your library first.'); return; }
    setExtra({ title: 'Surprise pick', items: [r] });
  };

  const unread = books.filter(b => b.status === 'tbr' || b.status === 'paused').length;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <H size={26}>Discover</H>
        <Text style={{ color: t.textMuted }}>Picked from the books you already own. Runs entirely on this phone, no internet needed.</Text>

        <ChipRow>
          <Chip label="Something new to read" on={!reread} onPress={() => setReread(false)} />
          <Chip label="Reread one I own" on={reread} onPress={() => setReread(true)} />
        </ChipRow>

        <Label>OR DESCRIBE WHAT YOU WANT</Label>
        <Field label="For example: something that makes me cry" value={ask} onChangeText={setAsk} onSubmitEditing={runAsk} returnKeyType="search" />
        <Btn label="Find books" onPress={runAsk} disabled={!ask.trim()} />
        {asked && (
          <View style={{ marginTop: 12 }}>
            {hasStructure(asked.intent) && asked.result.length > 0 && <Text style={{ color: t.accent, marginBottom: 8 }}>{`Understood: ${asked.intent.understood.join(' · ')}`}</Text>}
            {asked.result.length === 0 && (
              <Text style={{ color: t.textMuted }}>
                I could not match that to a mood, genre or length. Try words like cosy, cry, adventure, romance, mystery or short. Nothing suitable is unread in your library yet if you did use those.
              </Text>
            )}
            {asked.result.map(r => <RecCard key={r.book.id} r={r} onOpen={setOpen} onAct={act} />)}
          </View>
        )}

        <Label>HOW DO YOU WANT TO FEEL?</Label>
        <ChipRow>{MOODS.map(m => <Chip key={m} label={m} on={mood === m} onPress={() => setMood(mood === m ? null : m)} />)}</ChipRow>
        <Btn label="🎲 Surprise me" kind="ghost" onPress={surprise} disabled={unread === 0} />

        {extra && (
          <View style={{ marginTop: 16 }}>
            <H>{extra.title}</H>
            {extra.items.length === 0 ? <Text style={{ color: t.textMuted }}>No similar books found yet. Add genres and moods to your books.</Text>
              : extra.items.map(r => <RecCard key={r.book.id} r={r} onOpen={setOpen} onAct={act} />)}
            <Btn label="Close" kind="ghost" onPress={() => setExtra(null)} />
          </View>
        )}

        <View style={{ marginTop: 20 }}>
          <H>Made for your bookshelf</H>
          {books.length === 0 ? (
            <Empty title="No books yet" body="Import a few books in the Library tab, then come back for suggestions." />
          ) : result.items.length === 0 ? (
            <Empty title="Nothing left to suggest" body="Every book here is read, in progress, or hidden. Import more, or change a book's status." />
          ) : (
            <>
              {result.coldStart && (
                <Text style={{ color: t.textMuted, marginBottom: 10 }}>
                  Not personalised yet. Pick favourite genres in Profile, tag your books with genres, and rate what you finish.
                </Text>
              )}
              {result.items.map(r => <RecCard key={r.book.id} r={r} onOpen={setOpen} onAct={act} />)}
            </>
          )}
        </View>
      </ScrollView>
      <BookDetail book={current} onClose={() => setOpen(null)} />
    </View>
  );
}
