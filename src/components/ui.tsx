import React from 'react';
import { Pressable, StyleProp, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle } from 'react-native';
import { useStore } from '../app/AppContext';

export const SERIF = 'serif';

export function Btn(props: {
  label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { theme: t } = useStore();
  const kind = props.kind ?? 'primary';
  const bg = kind === 'primary' ? t.accent : 'transparent';
  const border = kind === 'danger' ? t.danger : kind === 'ghost' ? t.textMuted : t.accent;
  const color = kind === 'primary' ? t.accentText : kind === 'danger' ? t.danger : t.text;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={props.label} disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [{
        backgroundColor: bg, borderColor: border, borderWidth: 1, borderRadius: 10,
        paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center', minHeight: 44,
        justifyContent: 'center', opacity: props.disabled ? 0.4 : pressed ? 0.7 : 1,
      }, props.style]}>
      <Text style={{ color, fontWeight: '600' }}>{props.label}</Text>
    </Pressable>
  );
}

export function Chip(props: { label: string; on: boolean; onPress: () => void; danger?: boolean }): React.JSX.Element {
  const { theme: t } = useStore();
  const col = props.danger ? t.danger : t.accent;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: props.on }} accessibilityLabel={props.label}
      onPress={props.onPress}
      style={{
        borderWidth: 1, borderColor: props.on ? col : t.textMuted, backgroundColor: props.on ? col : 'transparent',
        borderRadius: 18, paddingVertical: 7, paddingHorizontal: 12, marginRight: 8, marginBottom: 8, minHeight: 36,
        justifyContent: 'center',
      }}>
      <Text style={{ color: props.on ? t.accentText : t.text, fontSize: 13 }}>{props.label}</Text>
    </Pressable>
  );
}

export function ChipRow(props: { children: React.ReactNode }): React.JSX.Element {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{props.children}</View>;
}

export function Stars(props: { value: number | null; onChange: (v: number | null) => void }): React.JSX.Element {
  const { theme: t } = useStore();
  return (
    <View style={{ flexDirection: 'row' }}>
      {[1, 2, 3, 4, 5].map(n => (
        <Pressable
          key={n} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
          onPress={() => props.onChange(props.value === n ? null : n)}
          style={{ padding: 6, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 26, color: (props.value ?? 0) >= n ? t.accent : t.textMuted }}>
            {(props.value ?? 0) >= n ? '★' : '☆'}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Field(props: TextInputProps & { label: string }): React.JSX.Element {
  const { theme: t } = useStore();
  const { label, style, ...rest } = props;
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ color: t.textMuted, fontSize: 12, marginBottom: 4 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label} placeholderTextColor={t.textMuted}
        style={[{
          color: t.text, backgroundColor: t.panelAlt, borderRadius: 10, paddingHorizontal: 12,
          paddingVertical: 10, borderWidth: 1, borderColor: t.woodDark, minHeight: 44,
        }, style as StyleProp<TextStyle>]}
        {...rest}
      />
    </View>
  );
}

export function H(props: { children: React.ReactNode; size?: number }): React.JSX.Element {
  const { theme: t } = useStore();
  return <Text style={{ color: t.text, fontFamily: SERIF, fontSize: props.size ?? 20, fontWeight: '700', marginBottom: 8 }}>{props.children}</Text>;
}

export function Label(props: { children: React.ReactNode }): React.JSX.Element {
  const { theme: t } = useStore();
  return <Text style={{ color: t.textMuted, fontSize: 12, marginTop: 12, marginBottom: 6, letterSpacing: 0.5 }}>{props.children}</Text>;
}

export function Empty(props: { title: string; body: string; children?: React.ReactNode }): React.JSX.Element {
  const { theme: t } = useStore();
  return (
    <View style={{ alignItems: 'center', padding: 32 }}>
      <Text style={{ fontSize: 44, marginBottom: 8 }}>📚</Text>
      <Text style={{ color: t.text, fontFamily: SERIF, fontSize: 20, textAlign: 'center', marginBottom: 6 }}>{props.title}</Text>
      <Text style={{ color: t.textMuted, textAlign: 'center', marginBottom: 16 }}>{props.body}</Text>
      {props.children}
    </View>
  );
}
