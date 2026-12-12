import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { useStats } from '../app/useStats';
import { Btn, Chip, ChipRow, Empty, H } from '../components/ui';
import * as repo from '../db/repo';
import { formatDuration } from '../domain/stats';
import {
  ACHIEVEMENTS, bookDna, DECORATIONS, goalProgress, heatmap, MIN_DAY_SECONDS, timeline, treeStage, weeklyQuests,
  wrapped, xpForLevel, type WrappedPeriod,
} from '../gamification/engine';
import { ProfileScreen } from './ProfileScreen';

type Seg = 'progress' | 'wrapped' | 'dna' | 'taste';
const DAY_MS = 86400000;

function Bar(props: { fraction: number }): React.JSX.Element {
  const { theme: t } = useStore();
  return (
    <View style={{ height: 8, backgroundColor: t.woodDark, borderRadius: 4, overflow: 'hidden' }}>
      <View style={{ height: 8, width: `${Math.round(Math.min(1, Math.max(0, props.fraction)) * 100)}%`, backgroundColor: t.accent }} />
    </View>
  );
}

function Card(props: { children: React.ReactNode }): React.JSX.Element {
  const { theme: t } = useStore();
  return <View style={{ backgroundColor: t.panel, borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: t.woodDark }}>{props.children}</View>;
}

function Progress(): React.JSX.Element {
  const { theme: t, db, books, settings, achievements, reload } = useStore();
  const { snapshot, now, xp, level, streak, daily } = useStats();
  const quests = weeklyQuests(snapshot, now);
  const goals = goalProgress(books, now, settings.monthlyGoal, settings.yearlyGoal);
  const grid = useMemo(() => heatmap(daily, now), [daily, now]);
  const tl = timeline(books);
  const stage = treeStage(level.level);
  const unlocked = new Map(achievements.map(a => [a.id, a.unlockedAt]));
  const opacity = [0.08, 0.3, 0.5, 0.75, 1];

  const setGoal = async (k: 'monthlyGoal' | 'yearlyGoal', v: number): Promise<void> => {
    await repo.setSetting(db, k, v);
    await reload();
  };

  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ fontSize: 56, marginRight: 14 }}>{stage.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontFamily: 'serif', fontSize: 22, fontWeight: '700' }}>{`Level ${level.level} · ${stage.name}`}</Text>
            <Text style={{ color: t.textMuted, marginBottom: 6 }}>{xp.total} XP · {level.needed - level.into} XP to level {level.level + 1}</Text>
            <Bar fraction={level.fraction} />
          </View>
        </View>
        {stage.next && <Text style={{ color: t.textMuted, fontSize: 12, marginTop: 8 }}>Your tree becomes a {treeStage(stage.next).name.toLowerCase()} at level {stage.next} ({xpForLevel(stage.next)} XP).</Text>}
        {xp.parts.map(p => <Text key={p.label} style={{ color: t.textMuted, fontSize: 12, marginTop: 2 }}>{p.label}: {p.xp}</Text>)}
      </Card>

      <Card>
        <Text style={{ color: t.text, fontSize: 18 }}>{`🔥 ${streak.current}-day streak`}</Text>
        <Text style={{ color: t.textMuted }}>Best: {streak.longest} days. Any day with {MIN_DAY_SECONDS / 60}+ minutes of reading counts.</Text>
      </Card>

      <H>Reading goals</H>
      <Card>
        {([
          ['Books this month', goals.month, 'monthlyGoal', settings.monthlyGoal],
          ['Books this year', goals.year, 'yearlyGoal', settings.yearlyGoal],
        ] as const).map(([label, g, key, val]) => (
          <View key={key} style={{ marginBottom: 12 }}>
            <Text style={{ color: t.text }}>{label}: {g.done} / {g.goal}{g.done >= g.goal ? '  ✓ done' : ''}</Text>
            <Bar fraction={g.done / g.goal} />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
              <Text style={{ color: t.textMuted, flex: 1 }}>{`Goal: ${val}`}</Text>
              <Btn label="−" kind="ghost" onPress={() => setGoal(key, val - 1)} style={{ width: 60, marginRight: 8 }} />
              <Btn label="＋" kind="ghost" onPress={() => setGoal(key, val + 1)} style={{ width: 60 }} />
            </View>
          </View>
        ))}
      </Card>

      <H>Quests this week</H>
      <Card>
        {quests.map(q => (
          <View key={q.id} style={{ marginBottom: 10 }}>
            <Text style={{ color: t.text }}>{q.done ? '✅ ' : '⬜ '}{q.title} ({q.progress}/{q.target})</Text>
            <Bar fraction={q.progress / q.target} />
          </View>
        ))}
      </Card>

      <H>Reading calendar</H>
      <Card>
        <View accessibilityLabel="Reading calendar for the last 12 weeks" style={{ flexDirection: 'row', justifyContent: 'center' }}>
          {grid.map((col, w) => (
            <View key={w} style={{ marginHorizontal: 2 }}>
              {col.map(c => (
                <View key={c.key} accessibilityLabel={`${c.key}: ${formatDuration(c.seconds)}`}
                  style={{ width: 22, height: 22, borderRadius: 4, marginVertical: 2, backgroundColor: c.future ? 'transparent' : t.accent, opacity: c.future ? 1 : opacity[c.level], borderWidth: c.future ? 1 : 0, borderColor: t.woodDark }} />
              ))}
            </View>
          ))}
        </View>
        <Text style={{ color: t.textMuted, fontSize: 12, textAlign: 'center', marginTop: 6 }}>Last 12 weeks, Monday at the top. Darker means more minutes.</Text>
      </Card>

      <H>Achievements ({unlocked.size}/{ACHIEVEMENTS.length})</H>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14 }}>
        {ACHIEVEMENTS.map(a => {
          const at = unlocked.get(a.id);
          const fresh = at != null && now - at < 3 * DAY_MS;
          return (
            <View key={a.id} accessibilityLabel={`${a.title}, ${at ? 'unlocked' : 'locked'}. ${a.description}`}
              style={{ width: '31%', margin: '1%', padding: 8, borderRadius: 12, backgroundColor: t.panel, borderWidth: 1, borderColor: at ? t.accent : t.woodDark, opacity: at ? 1 : 0.5, alignItems: 'center' }}>
              <Text style={{ fontSize: 28 }}>{at ? a.icon : '🔒'}</Text>
              <Text style={{ color: t.text, fontSize: 12, textAlign: 'center', fontWeight: '600' }}>{a.title}</Text>
              <Text style={{ color: t.textMuted, fontSize: 10, textAlign: 'center' }}>{a.description}</Text>
              {fresh && <Text style={{ color: t.accent, fontSize: 10, fontWeight: '700' }}>NEW</Text>}
            </View>
          );
        })}
      </View>

      <H>Library decorations</H>
      <Card>
        {DECORATIONS.map(d => (
          <Text key={d.id} style={{ color: level.level >= d.level ? t.text : t.textMuted, marginBottom: 4 }}>
            {level.level >= d.level ? d.emoji : '🔒'} {d.name} {level.level >= d.level ? '(shown in your Library)' : `(unlocks at level ${d.level})`}
          </Text>
        ))}
      </Card>

      <H>Reading timeline</H>
      <Card>
        {tl.length === 0 && <Text style={{ color: t.textMuted }}>Finished books appear here in order.</Text>}
        {tl.map(x => (
          <Text key={x.book.id} style={{ color: t.text, marginBottom: 6 }}>
            {new Date(x.at).toLocaleDateString()}  ·  {x.book.title}{x.book.rating ? `  ${'★'.repeat(x.book.rating)}` : ''}
          </Text>
        ))}
      </Card>
    </>
  );
}

function Row(p: { k: string; v: string }): React.JSX.Element {
  const { theme: t } = useStore();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
      <Text style={{ color: t.textMuted }}>{p.k}</Text><Text style={{ color: t.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' }}>{p.v}</Text>
    </View>
  );
}

function WrappedView(): React.JSX.Element {
  const { theme: t } = useStore();
  const { snapshot, now } = useStats();
  const d = new Date(now);
  const lastM = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const options: { key: string; label: string; period: WrappedPeriod }[] = [
    { key: 'm0', label: 'This month', period: { kind: 'month', year: d.getFullYear(), month: d.getMonth() } },
    { key: 'm1', label: 'Last month', period: { kind: 'month', year: lastM.getFullYear(), month: lastM.getMonth() } },
    { key: 'y0', label: 'This year', period: { kind: 'year', year: d.getFullYear() } },
    { key: 'y1', label: 'Last year', period: { kind: 'year', year: d.getFullYear() - 1 } },
  ];
  const [sel, setSel] = useState('m0');
  const w = wrapped(options.find(o => o.key === sel)!.period, snapshot);
  const empty = w.books.length === 0 && w.minutes === 0;
  return (
    <>
      <ChipRow>{options.map(o => <Chip key={o.key} label={o.label} on={sel === o.key} onPress={() => setSel(o.key)} />)}</ChipRow>
      <Card>
        <Text style={{ color: t.accent, fontFamily: 'serif', fontSize: 22, fontWeight: '700' }}>Reading Wrapped · {w.label}</Text>
        {empty ? <Text style={{ color: t.textMuted, marginTop: 8 }}>No reading recorded in this period yet.</Text> : (
          <>
            <Row k="Books finished" v={String(w.books.length)} />
            <Row k="Time reading" v={formatDuration(w.minutes * 60)} />
            <Row k="Days you read" v={String(w.daysRead)} />
            <Row k="Reading sessions" v={String(w.sessions)} />
            <Row k="Longest session" v={formatDuration(w.longestSessionMin * 60)} />
            <Row k="Top genre" v={w.topGenre ?? '–'} />
            <Row k="Most common mood" v={w.topMood ?? '–'} />
            <Row k="Average rating" v={w.averageRating != null ? `${w.averageRating} ★` : '–'} />
            <Row k="Busiest day" v={w.busiestWeekday ?? '–'} />
            <Row k="Highlights saved" v={String(w.highlights)} />
            {w.topBook && <Row k="Favourite book" v={w.topBook.title} />}
          </>
        )}
      </Card>
      {w.books.length > 0 && <Card>{w.books.map(b => <Text key={b.id} style={{ color: t.text, marginBottom: 4 }}>📗 {b.title}{b.rating ? `  ${'★'.repeat(b.rating)}` : ''}</Text>)}</Card>}
    </>
  );
}

function DnaView(): React.JSX.Element {
  const { theme: t, books } = useStore();
  const dna = useMemo(() => bookDna(books), [books]);
  if (!dna.enough) {
    return <Empty title="Your Book DNA is still forming" body={`Add genres to at least 3 books (finished, rated or favourited ones count most). So far: ${dna.booksConsidered}.`} />;
  }
  return (
    <>
      <Card>
        <Text style={{ color: t.textMuted, fontSize: 12 }}>YOUR READING PERSONALITY</Text>
        <Text style={{ color: t.accent, fontFamily: 'serif', fontSize: 28, fontWeight: '700' }}>{dna.label}</Text>
        <Text style={{ color: t.textMuted }}>Based on {dna.booksConsidered} books{dna.averageRating != null ? ` · average rating ${dna.averageRating} ★` : ''}</Text>
      </Card>
      {([['Genres', dna.genres], ['Moods', dna.moods]] as const).map(([title, rows]) => (
        <Card key={title}>
          <Text style={{ color: t.text, fontWeight: '700', marginBottom: 8 }}>{title}</Text>
          {rows.length === 0 && <Text style={{ color: t.textMuted }}>Tag your books with moods to see this.</Text>}
          {rows.map(r => (
            <View key={r.name} style={{ marginBottom: 8 }}>
              <Text style={{ color: t.text }}>{r.name} · {r.share}%</Text>
              <Bar fraction={r.share / 100} />
            </View>
          ))}
        </Card>
      ))}
    </>
  );
}

export function YouScreen(): React.JSX.Element {
  const { theme: t } = useStore();
  const [seg, setSeg] = useState<Seg>('progress');
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <H size={26}>You</H>
        <ChipRow>
          {([['progress', 'Progress'], ['wrapped', 'Wrapped'], ['dna', 'Book DNA'], ['taste', 'Taste & settings']] as [Seg, string][]).map(([k, l]) => (
            <Chip key={k} label={l} on={seg === k} onPress={() => setSeg(k)} />
          ))}
        </ChipRow>
      </View>
      {seg === 'taste' ? <ProfileScreen /> : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40 }}>
          {seg === 'progress' && <Progress />}
          {seg === 'wrapped' && <WrappedView />}
          {seg === 'dna' && <DnaView />}
        </ScrollView>
      )}
    </View>
  );
}
