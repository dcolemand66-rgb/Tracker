import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, View, StyleSheet, AccessibilityInfo } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

// Animated "portal" background: a green swirling portal (rotating dashed
// rings that pulse) with glowing specks drifting up through the dark.
// variant="drawer" is the full effect for the nav drawer; variant="app" is a
// quieter version that sits behind every screen.
//
// Everything uses native-driver transforms/opacity, and it stays still if the
// phone's "remove animations" accessibility setting is on.
const GREEN = '#97ce4c';
const LIME = '#b9f06a';
const BLUE = '#4fc3f7';
const YELLOW = '#f4d03f';

function seeded(i) {
  const x = Math.sin(i * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function spinLoop(value, duration) {
  return Animated.loop(
    Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true })
  );
}

export default function PortalBackdrop({ variant }) {
  const isDrawer = variant !== 'app';
  const [size, setSize] = useState({ w: 280, h: 640 });
  const [still, setStill] = useState(false);

  const spinA = useRef(new Animated.Value(0)).current;
  const spinB = useRef(new Animated.Value(0)).current;
  const spinC = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  const count = isDrawer ? 16 : 9;
  const particles = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: 4 + seeded(i + 1) * 92,
        size: 2 + Math.round(seeded(i + 7) * 3),
        color: [GREEN, LIME, BLUE, YELLOW][i % 4],
        dur: 9000 + Math.round(seeded(i + 13) * 9000),
        delay: Math.round(seeded(i + 21) * 8000),
        drift: (seeded(i + 31) - 0.5) * 44,
      })),
    [count]
  );
  const prog = useRef(null);
  if (!prog.current) prog.current = particles.map(() => new Animated.Value(0));

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => {
        if (alive && r) setStill(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (still) return undefined;
    const anims = [
      spinLoop(spinA, 22000),
      spinLoop(spinB, 14000),
      spinLoop(spinC, 34000),
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])
      ),
    ];
    prog.current.forEach((v, i) => {
      anims.push(Animated.sequence([Animated.delay(particles[i].delay), spinLoop(v, particles[i].dur)]));
    });
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [still, particles, spinA, spinB, spinC, pulse]);

  const P = isDrawer ? 260 : 320;
  const portalStyle = isDrawer
    ? { top: -90, right: -P * 0.42, opacity: 1 }
    : { top: 70, right: -P * 0.62, opacity: 0.45 };

  const rot = (v, reverse) =>
    v.interpolate({ inputRange: [0, 1], outputRange: reverse ? ['360deg', '0deg'] : ['0deg', '360deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] });

  function disc(d) {
    return { position: 'absolute', width: d, height: d, borderRadius: d / 2, left: (P - d) / 2, top: (P - d) / 2 };
  }

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      <LinearGradient
        colors={isDrawer ? ['#0b1613', '#070d0b', '#040806'] : ['#0a1411', '#070d0b', '#060a09']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      <View style={[styles.portal, { width: P, height: P }, portalStyle]}>
        <Animated.View style={[disc(P), { backgroundColor: GREEN, opacity: 0.07, transform: [{ scale }] }]} />
        <Animated.View style={[disc(P * 0.82), { backgroundColor: GREEN, opacity: 0.1, transform: [{ scale }] }]} />
        <Animated.View style={[disc(P * 0.64), { backgroundColor: LIME, opacity: 0.14 }]} />

        <Animated.View
          style={[disc(P * 0.9), { borderWidth: 3, borderColor: GREEN, borderStyle: 'dashed', transform: [{ rotate: rot(spinA) }] }]}
        />
        <Animated.View
          style={[disc(P * 0.72), { borderWidth: 2, borderColor: LIME, borderStyle: 'dotted', transform: [{ rotate: rot(spinB, true) }] }]}
        />
        <Animated.View
          style={[disc(P * 0.54), { borderWidth: 4, borderColor: BLUE, opacity: 0.75, borderStyle: 'dashed', transform: [{ rotate: rot(spinC) }] }]}
        />
        <Animated.View style={[disc(P * 0.36), { backgroundColor: '#c9f77a', opacity: 0.85, transform: [{ scale }] }]} />
        <View style={[disc(P * 0.24), { backgroundColor: '#1c4a12', opacity: 0.9 }]} />
      </View>

      {particles.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: p.left + '%',
            bottom: -10,
            width: p.size,
            height: p.size,
            borderRadius: p.size / 2,
            backgroundColor: p.color,
            opacity: still
              ? 0.35
              : prog.current[i].interpolate({ inputRange: [0, 0.12, 0.85, 1], outputRange: [0, 0.9, 0.7, 0] }),
            transform: [
              {
                translateY: prog.current[i].interpolate({ inputRange: [0, 1], outputRange: [0, -(size.h + 30)] }),
              },
              {
                translateX: prog.current[i].interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.drift, 0] }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  portal: { position: 'absolute' },
});
