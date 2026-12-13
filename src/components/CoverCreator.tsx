import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { COVER_PALETTES, COVER_PATTERNS, COVER_SYMBOLS, effectiveCover, type CoverDesign } from '../domain/cover';
import type { Book } from '../domain/types';
import { CoverArt } from './CoverArt';
import { Btn, Chip, ChipRow, H, Label } from './ui';

/** Designs a cover for a book that has none. The spine colour follows the chosen palette. */
export function CoverCreator(props: {
  book: Pick<Book, 'id' | 'title' | 'author' | 'cover'> & { format?: Book['format'] }; visible: boolean; onClose: () => void; onApply: (c: CoverDesign | null) => void;
}): React.JSX.Element {
  const { theme: t } = useStore();
  const [d, setD] = useState<CoverDesign>(effectiveCover(props.book));
  useEffect(() => { if (props.visible) setD(effectiveCover(props.book)); }, [props.visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal visible={props.visible} animationType="slide" transparent onRequestClose={props.onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: t.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '92%' }}>
          <ScrollView contentContainerStyle={{ padding: 18 }}>
            <H size={22}>Design a cover</H>
            <View style={{ alignItems: 'center', marginVertical: 8 }}><CoverArt book={props.book} width={140} design={d} /></View>
            <Label>COLOUR (the spine on your shelf matches)</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {COVER_PALETTES.map((p, i) => (
                <Pressable key={p.name} accessibilityRole="button" accessibilityLabel={`${p.name} colour`} accessibilityState={{ selected: d.palette === i }}
                  onPress={() => setD({ ...d, palette: i })}
                  style={{ width: 44, height: 44, borderRadius: 22, margin: 4, backgroundColor: p.bg, borderWidth: 3, borderColor: d.palette === i ? t.accent : 'transparent' }} />
              ))}
            </View>
            <Label>PATTERN</Label>
            <ChipRow>{COVER_PATTERNS.map(p => <Chip key={p} label={p} on={d.pattern === p} onPress={() => setD({ ...d, pattern: p })} />)}</ChipRow>
            <Label>SYMBOL</Label>
            <ChipRow>
              <Chip label="none" on={d.symbol === null} onPress={() => setD({ ...d, symbol: null })} />
              {COVER_SYMBOLS.map(s => <Chip key={s} label={s} on={d.symbol === s} onPress={() => setD({ ...d, symbol: s })} />)}
            </ChipRow>
            <View style={{ flexDirection: 'row', marginTop: 14 }}>
              <Btn label="Cancel" kind="ghost" onPress={props.onClose} style={{ flex: 1, marginRight: 8 }} />
              <Btn label="Use this cover" onPress={() => { props.onApply(d); props.onClose(); }} style={{ flex: 1 }} />
            </View>
            <Btn label="Back to automatic cover" kind="ghost" onPress={() => { props.onApply(null); props.onClose(); }} style={{ marginTop: 10 }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
