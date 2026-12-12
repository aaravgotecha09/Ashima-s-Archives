import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useStore } from '../app/AppContext';
import { shelfPalette } from '../theme/shelfStyle';

/** Warm lamp glow built from stacked translucent discs; gently breathes unless reduced motion is on. */
export function Lamp(): React.JSX.Element {
  const { theme: t, settings } = useStore();
  const p = shelfPalette(t, settings);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (settings.reducedMotion) { pulse.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, settings.reducedMotion]);

  const op = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const sizes = [200, 150, 100, 60];
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', right: -50, top: -70, width: 200, height: 200, opacity: op, alignItems: 'center', justifyContent: 'center' }}>
      {sizes.map((s, i) => (
        <View key={s} style={{ position: 'absolute', width: s, height: s, borderRadius: s / 2, backgroundColor: p.glow, opacity: Math.min(0.4, (0.05 + i * 0.05) * p.glowStrength) }} />
      ))}
    </Animated.View>
  );
}
