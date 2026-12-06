import React, { useRef, useState } from 'react';
import { Animated, Easing, Pressable, View, StyleSheet } from 'react-native';
import { CARD } from './theme';

// A card with real depth that flips over when tapped.
//
// 3D look: a darker "edge" slab sits just under the card so it reads as having
// thickness, a soft colored shadow lifts it off the page, and the card presses
// down toward the slab when you touch it.
//
// Flip: the card turns edge-on (rotateY to 90deg), swaps to the other face while
// it is invisible, then turns the rest of the way. Each face is laid out on its
// own, so the back can be taller or shorter than the front (a video plus
// details, for example) - nothing has to share a fixed height.
//
// front / back are functions: front({ flip }) and back({ flip, ready }). `ready`
// turns true once a flip has finished, so heavy content (a video player) is
// only created after the animation instead of during it.
function shade(hex, f) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#1b140e';
  const n = parseInt(m[1], 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return 'rgb(' + c((n >> 16) & 255) + ',' + c((n >> 8) & 255) + ',' + c(n & 255) + ')';
}

export default function Card3D({ front, back, accent, startFlipped, style }) {
  const [side, setSide] = useState(startFlipped ? 'back' : 'front');
  const [ready, setReady] = useState(true);
  const rot = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);

  function flip() {
    if (busy.current) return;
    busy.current = true;
    setReady(false);
    Animated.timing(rot, {
      toValue: 90,
      duration: 160,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setSide((s) => (s === 'front' ? 'back' : 'front'));
      rot.setValue(-90);
      Animated.timing(rot, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(() => {
        busy.current = false;
        setReady(true);
      });
    });
  }

  function pressTo(v) {
    Animated.timing(press, { toValue: v, duration: 90, useNativeDriver: true }).start();
  }

  const rotateY = rot.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] });
  const tint = accent || '#97ce4c';

  return (
    <View style={[styles.wrap, style]}>
      <View style={[styles.edge, { backgroundColor: shade(tint, 0.38) }]} />
      <Animated.View
        style={[
          styles.card,
          { shadowColor: tint },
          { transform: [{ perspective: 1100 }, { rotateY }, { translateY: press }] },
        ]}
      >
        {side === 'front' ? (
          <Pressable onPressIn={() => pressTo(4)} onPressOut={() => pressTo(0)} onPress={flip}>
            {front({ flip })}
          </Pressable>
        ) : (
          <Pressable onPress={flip}>{back({ flip, ready })}</Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 20, paddingBottom: 10 },
  edge: { position: 'absolute', left: 6, right: 6, top: 16, bottom: 0, borderRadius: 22 },
  card: {
    backgroundColor: CARD,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    elevation: 10,
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
});
