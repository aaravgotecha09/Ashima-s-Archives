import React, { useState } from 'react';
import { Pressable, StatusBar, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppProvider, useStore } from './src/app/AppContext';
import { CabinetScreen } from './src/screens/CabinetScreen';
import { MemoryCardEditor } from './src/components/MemoryCardEditor';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { JournalScreen } from './src/screens/JournalScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { ReaderScreen } from './src/screens/ReaderScreen';
import { YouScreen } from './src/screens/YouScreen';
import { Welcome } from './src/components/Welcome';

const TABS = [
  { key: 'library', label: 'Library', icon: '📚', Screen: LibraryScreen },
  { key: 'discover', label: 'Discover', icon: '✨', Screen: DiscoverScreen },
  { key: 'cabinet', label: 'Cabinet', icon: '🗃️', Screen: CabinetScreen },
  { key: 'journal', label: 'Journal', icon: '✒️', Screen: JournalScreen },
  { key: 'you', label: 'You', icon: '🌳', Screen: YouScreen },
] as const;

function Shell(): React.JSX.Element {
  const { theme: t, reading, closeReader } = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('library');
  const Active = TABS.find(x => x.key === tab)!.Screen;
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      <StatusBar barStyle={t.statusBar} />
      <View style={{ flex: 1 }}><Active /></View>
      <View style={{
        flexDirection: 'row', backgroundColor: t.panel, borderTopWidth: 1, borderTopColor: t.woodDark,
        paddingBottom: insets.bottom,
      }}>
        {TABS.map(x => (
          <Pressable key={x.key} accessibilityRole="tab" accessibilityState={{ selected: tab === x.key }}
            accessibilityLabel={x.label} onPress={() => setTab(x.key)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 8, minHeight: 56, justifyContent: 'center' }}>
            <Text style={{ fontSize: 20, opacity: tab === x.key ? 1 : 0.55 }}>{x.icon}</Text>
            <Text style={{ fontSize: 11, color: tab === x.key ? t.accent : t.textMuted, fontWeight: tab === x.key ? '700' : '400' }}>{x.label}</Text>
          </Pressable>
        ))}
      </View>
      <MemoryCardEditor />
      <Welcome />
      {reading && <ReaderScreen key={reading.id} book={reading} onClose={closeReader} />}
    </View>
  );
}

export default function App(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Shell />
      </AppProvider>
    </SafeAreaProvider>
  );
}
