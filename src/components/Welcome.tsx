import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text } from 'react-native';
import { useStore } from '../app/AppContext';

/** Personalised opening: "Welcome back, Ashima." Fades in, holds, fades out; tap to skip. */
export function Welcome(): React.JSX.Element | null {
  const { theme: t, settings } = useStore();
  const [shown, setShown] = useState(true);
  const op = useRef(new Animated.Value(settings.reducedMotion ? 1 : 0)).current;

  useEffect(() => {
    if (settings.reducedMotion) {
      const h = setTimeout(() => setShown(false), 900);
      return () => clearTimeout(h);
    }
    const anim = Animated.sequence([
      Animated.timing(op, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(1100),
      Animated.timing(op, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => { if (finished) setShown(false); });
    return () => anim.stop();
  }, [op, settings.reducedMotion]);

  if (!shown) return null;
  const name = settings.userName.trim();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Dismiss welcome" onPress={() => setShown(false)}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ opacity: op, alignItems: 'center' }}>
        <Text style={{ fontSize: 40, marginBottom: 12 }}>🕯️</Text>
        <Text style={{ color: t.accent, fontFamily: 'serif', fontSize: 28, fontWeight: '700' }}>
          {name ? `Welcome back, ${name}` : 'Welcome back'}
        </Text>
        <Text style={{ color: t.textMuted, marginTop: 8 }}>Your library is waiting</Text>
      </Animated.View>
    </Pressable>
  );
}
