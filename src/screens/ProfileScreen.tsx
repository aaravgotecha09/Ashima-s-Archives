import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { Btn, Chip, ChipRow, Field, H, Label } from '../components/ui';
import * as repo from '../db/repo';
import { GENRES, LengthPref, MOODS, TasteProfile, ThemeKey } from '../domain/types';
import { THEMES } from '../theme/themes';
import { LIGHTING, WALLPAPERS, WOODS } from '../theme/shelfStyle';

const LENGTHS: { key: LengthPref; label: string }[] = [
  { key: 'any', label: 'Any length' }, { key: 'short', label: 'Short (<250 pp)' },
  { key: 'medium', label: 'Medium' }, { key: 'long', label: 'Long (450+ pp)' },
];
const toggle = (a: string[], v: string): string[] => (a.includes(v) ? a.filter(x => x !== v) : [...a, v]);

export function ProfileScreen(): React.JSX.Element {
  const { theme: t, db, profile, settings, books, journal, feedback, reload } = useStore();
  const [name, setName] = useState(settings.userName);
  const [authors, setAuthors] = useState(profile.favouriteAuthors.join(', '));
  useEffect(() => { setAuthors(profile.favouriteAuthors.join(', ')); }, [profile.favouriteAuthors]);

  const save = async (p: TasteProfile): Promise<void> => { await repo.saveProfile(db, p); await reload(); };
  const favGenre = (g: string): Promise<void> => save({
    ...profile, favouriteGenres: toggle(profile.favouriteGenres, g), avoidGenres: profile.avoidGenres.filter(x => x !== g),
  });
  const avoidGenre = (g: string): Promise<void> => save({
    ...profile, avoidGenres: toggle(profile.avoidGenres, g), favouriteGenres: profile.favouriteGenres.filter(x => x !== g),
  });
  const saveAuthors = (): Promise<void> => save({
    ...profile, favouriteAuthors: Array.from(new Set(authors.split(',').map(x => x.trim()).filter(Boolean))),
  });

  const reset = (): void => {
    Alert.alert('Reset your taste profile?',
      'This clears your favourite/avoided genres, authors, moods and all recommendation feedback. Your books, ratings, journal and shelves are not touched.',
      [{ text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: async () => { await repo.resetTaste(db); await reload(); } }]);
  };

  const setS = async (k: 'theme' | 'reducedMotion' | 'userName' | 'woodType' | 'wallpaper' | 'lighting', v: string | boolean): Promise<void> => {
    await repo.setSetting(db, k, v);
    await reload();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <H size={26}>Your taste</H>
        <Text style={{ color: t.textMuted }}>These choices tune Discover. Ratings and feedback teach it more over time. Nothing leaves this phone.</Text>

        <Label>GENRES YOU LOVE</Label>
        <ChipRow>{GENRES.map(g => <Chip key={g} label={g} on={profile.favouriteGenres.includes(g)} onPress={() => favGenre(g)} />)}</ChipRow>
        <Label>GENRES TO AVOID</Label>
        <ChipRow>{GENRES.map(g => <Chip key={g} label={g} danger on={profile.avoidGenres.includes(g)} onPress={() => avoidGenre(g)} />)}</ChipRow>
        <Label>MOODS YOU ENJOY</Label>
        <ChipRow>{MOODS.map(m => <Chip key={m} label={m} on={profile.moods.includes(m)} onPress={() => save({ ...profile, moods: toggle(profile.moods, m) })} />)}</ChipRow>
        <Label>PREFERRED BOOK LENGTH</Label>
        <ChipRow>{LENGTHS.map(l => <Chip key={l.key} label={l.label} on={profile.lengthPref === l.key} onPress={() => save({ ...profile, lengthPref: l.key })} />)}</ChipRow>
        <Field label="Favourite authors (comma separated)" value={authors} onChangeText={setAuthors} />
        <Btn label="Save authors" kind="ghost" onPress={saveAuthors} />

        <H size={22}>{'\n'}Welcome message</H>
        <Field label="Your name (shown on the opening screen)" value={name} onChangeText={setName} maxLength={30} />
        <Btn label="Save name" kind="ghost" onPress={() => setS('userName', name.trim())} />

        <H size={22}>{'\n'}Shelf style</H>
        <Label>WOOD</Label>
        <ChipRow>
          <Chip label="Match theme" on={settings.woodType === 'auto'} onPress={() => setS('woodType', 'auto')} />
          {(Object.keys(WOODS) as (keyof typeof WOODS)[]).map(k => <Chip key={k} label={WOODS[k].name} on={settings.woodType === k} onPress={() => setS('woodType', k)} />)}
        </ChipRow>
        <Label>WALLPAPER</Label>
        <ChipRow>
          {(Object.keys(WALLPAPERS) as (keyof typeof WALLPAPERS)[]).map(k => <Chip key={k} label={WALLPAPERS[k]} on={settings.wallpaper === k} onPress={() => setS('wallpaper', k)} />)}
        </ChipRow>
        <Label>LIGHTING</Label>
        <ChipRow>
          {(Object.keys(LIGHTING) as (keyof typeof LIGHTING)[]).map(k => <Chip key={k} label={LIGHTING[k].name} on={settings.lighting === k} onPress={() => setS('lighting', k)} />)}
        </ChipRow>

        <H size={22}>{'\n'}Appearance</H>
        <ChipRow>
          {(Object.keys(THEMES) as ThemeKey[]).map(k => <Chip key={k} label={THEMES[k].name} on={settings.theme === k} onPress={() => setS('theme', k)} />)}
        </ChipRow>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={{ color: t.text, fontSize: 16 }}>Reduce motion</Text>
            <Text style={{ color: t.textMuted, fontSize: 12 }}>Turns off the lamp glow and book animations.</Text>
          </View>
          <Switch accessibilityLabel="Reduce motion" value={settings.reducedMotion} onValueChange={v => setS('reducedMotion', v)}
            trackColor={{ true: t.accent, false: t.woodDark }} thumbColor={t.text} />
        </View>

        <H size={22}>{'\n'}Your data</H>
        <Text style={{ color: t.textMuted }}>
          {books.length} books · {journal.length} journal entries · {feedback.length} feedback signals. Everything is stored on this device only, and the release build has no internet permission.
        </Text>
        <Btn label="Reset taste profile" kind="danger" onPress={reset} style={{ marginTop: 14 }} />
        <Text style={{ color: t.textMuted, marginTop: 24, fontSize: 12 }}>Ashima's Archive</Text>
      </ScrollView>
    </View>
  );
}
