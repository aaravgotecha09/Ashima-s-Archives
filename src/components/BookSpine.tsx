import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import type { Book } from '../domain/types';
import { spineColourOf } from '../domain/cover';
import { hashStr } from '../theme/themes';

export const SPINE_H_MAX = 150;

/** Deterministic spine geometry + colour derived from the book id. */
export function spineLook(book: Book): { w: number; h: number; color: string; band: boolean } {
  const h = hashStr(book.id);
  const pageBoost = book.pages ? Math.min(14, Math.round(book.pages / 60)) : 0;
  return {
    w: 28 + ((h >> 3) % 12) + pageBoost,
    h: 112 + ((h >> 7) % 38),
    color: spineColourOf(book),
    band: (h >> 11) % 2 === 0,
  };
}

export function BookSpine(props: { book: Book; onPress: (b: Book) => void; onLongPress?: (b: Book) => void; index: number }): React.JSX.Element {
  const { theme: t, settings } = useStore();
  const { book } = props;
  const look = spineLook(book);
  const lift = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(settings.reducedMotion ? 1 : 0)).current;

  useEffect(() => {
    if (settings.reducedMotion) { enter.setValue(1); return; }
    Animated.timing(enter, {
      toValue: 1, duration: 380, delay: Math.min(props.index, 12) * 45,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [enter, props.index, settings.reducedMotion]);

  const press = (down: boolean): void => {
    if (settings.reducedMotion) return;
    Animated.spring(lift, { toValue: down ? -10 : 0, useNativeDriver: true, friction: 6 }).start();
  };

  const textLen = look.h - 22;
  return (
    <Animated.View style={{
      opacity: enter,
      transform: [{ translateY: Animated.add(lift, enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] })) }],
      marginHorizontal: 1.5,
    }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${book.title}${book.author ? ' by ' + book.author : ''}${book.format === 'physical' ? ', hard copy' : ''}`}
        onPress={() => props.onPress(book)} onLongPress={() => props.onLongPress?.(book)} onPressIn={() => press(true)} onPressOut={() => press(false)}>
        <View style={{
          width: look.w, height: look.h, backgroundColor: look.color, borderTopLeftRadius: 3, borderTopRightRadius: 3,
          overflow: 'hidden', elevation: 4, shadowColor: '#000',
        }}>
          {/* left highlight and right shade give the spine a rounded, lit look */}
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: '#ffffff', opacity: 0.18 }} />
          <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 6, backgroundColor: '#000000', opacity: 0.28 }} />
          {/* gold bands */}
          <View style={{ position: 'absolute', top: 8, left: 0, right: 0, height: 2, backgroundColor: t.accent, opacity: 0.85 }} />
          <View style={{ position: 'absolute', top: 13, left: 0, right: 0, height: 1, backgroundColor: t.accent, opacity: 0.5 }} />
          {look.band && <View style={{ position: 'absolute', bottom: 18, left: 0, right: 0, height: 5, backgroundColor: t.accent, opacity: 0.35 }} />}
          <View style={{ position: 'absolute', bottom: 8, left: 0, right: 0, height: 2, backgroundColor: t.accent, opacity: 0.85 }} />
          {/* vertical title: a box as wide as the usable height, rotated 90deg about its centre */}
          <View pointerEvents="none" style={{
            position: 'absolute', width: textLen, height: look.w, left: look.w / 2 - textLen / 2, top: look.h / 2 - look.w / 2,
            transform: [{ rotate: '90deg' }], justifyContent: 'center',
          }}>
            <Text numberOfLines={1} style={{
              color: '#f6ead3', fontSize: look.w > 38 ? 13 : 11, textAlign: 'center', fontFamily: 'serif', fontWeight: '600',
              textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 },
            }}>{book.title}</Text>
          </View>
          {book.format === 'physical' && (
            <>
              {/* brass bookplate and a red ribbon marker: the hard-copy indicator */}
              <View style={{ position: 'absolute', top: 20, left: 5, right: 7, height: 11, borderRadius: 2, borderWidth: 1, borderColor: t.accent, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: t.accent, fontSize: 7, fontWeight: '800' }}>HC</Text>
              </View>
              <View style={{ position: 'absolute', bottom: 0, right: 8, width: 5, height: 24, backgroundColor: '#b3262e' }} />
            </>
          )}
          {book.favourite && (
            <Text style={{ position: 'absolute', bottom: 22, alignSelf: 'center', color: t.accent, fontSize: 10 }}>♥</Text>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}
