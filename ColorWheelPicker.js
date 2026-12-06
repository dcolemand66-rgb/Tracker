import React, { useState, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, PanResponder } from 'react-native';
import { INK, DIM } from './theme';

const HUE_STEPS = 48;

function hslToHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

const clamp01 = (n) => Math.max(0, Math.min(1, n));

// A 2D color picker: drag in the square for saturation/lightness, drag the
// strip below for hue.
//
// Why the thumb now sticks to your finger: the old version read
// locationX/locationY on every move, but on Android those get re-based onto
// whichever child view is under the finger, so the thumb jumped around and
// lagged. Now the touch's starting point is read once (on touch-down, when
// the target is reliably the square itself) and every move after that is
// that start plus how far the finger has travelled (dx/dy). That is exact,
// regardless of scrolling or which child the touch is over.
//
// onDragChange(true/false) lets a parent ScrollView freeze while you drag,
// otherwise the page scrolls instead of the picker moving on vertical drags.
export default function ColorWheelPicker({ onPick, onDragChange }) {
  const [hue, setHue] = useState(30);
  const [sat, setSat] = useState(0.75);
  const [lightY, setLightY] = useState(0.45); // 0 = top of square (light), 1 = bottom (dark)
  const [squareHeight, setSquareHeight] = useState(240);

  const squareSize = useRef({ w: 240, h: 240 });
  const stripWidth = useRef(300);
  const squareStart = useRef({ x: 0, y: 0 });
  const stripStart = useRef(0);

  // The PanResponders are created once, so they read the latest callback
  // through a ref instead of capturing a stale one.
  const dragCb = useRef(onDragChange);
  dragCb.current = onDragChange;
  const notify = (dragging) => {
    if (dragCb.current) dragCb.current(dragging);
  };

  // Keep a margin off pure white/black at the extreme edges so the thumb is
  // never sitting on a fully-washed-out or fully-black pixel.
  const light = 0.92 - lightY * 0.85;
  const currentColor = hslToHex(hue, sat, light);
  const pureHueColor = hslToHex(hue, 1, 0.5);

  function setFromSquare(x, y) {
    setSat(clamp01(x / (squareSize.current.w || 1)));
    setLightY(clamp01(y / (squareSize.current.h || 1)));
  }

  function setFromStrip(x) {
    setHue(Math.round(clamp01(x / (stripWidth.current || 1)) * 360));
  }

  const squarePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        squareStart.current = { x: locationX, y: locationY };
        setFromSquare(locationX, locationY);
        notify(true);
      },
      onPanResponderMove: (evt, g) => {
        setFromSquare(squareStart.current.x + g.dx, squareStart.current.y + g.dy);
      },
      onPanResponderRelease: () => notify(false),
      onPanResponderTerminate: () => notify(false),
    })
  ).current;

  const huePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        stripStart.current = evt.nativeEvent.locationX;
        setFromStrip(stripStart.current);
        notify(true);
      },
      onPanResponderMove: (evt, g) => setFromStrip(stripStart.current + g.dx),
      onPanResponderRelease: () => notify(false),
      onPanResponderTerminate: () => notify(false),
    })
  ).current;

  return (
    <View style={styles.wrap}>
      <View style={styles.previewRow}>
        <View style={[styles.previewSwatch, { backgroundColor: currentColor }]} />
        <View style={{ flex: 1 }}>
          <Text style={styles.previewLabel}>Selected color</Text>
          <Text style={styles.previewHex}>{currentColor}</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => onPick(currentColor)}>
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      <View
        style={[styles.satLightSquare, { height: squareHeight, backgroundColor: pureHueColor }]}
        onLayout={(e) => {
          const { width } = e.nativeEvent.layout;
          squareSize.current = { w: width, h: width };
          setSquareHeight(width);
        }}
        {...squarePan.panHandlers}
      >
        <View pointerEvents="none" style={styles.gradientRow}>
          {Array.from({ length: 20 }).map((_, i) => (
            <View key={i} style={{ flex: 1, backgroundColor: '#fff', opacity: 1 - i / 19 }} />
          ))}
        </View>
        <View pointerEvents="none" style={styles.gradientCol}>
          {Array.from({ length: 20 }).map((_, i) => (
            <View key={i} style={{ flex: 1, backgroundColor: '#000', opacity: i / 19 }} />
          ))}
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.squareThumb,
            {
              left: `${sat * 100}%`,
              top: `${lightY * 100}%`,
              backgroundColor: currentColor,
            },
          ]}
        />
      </View>

      <Text style={styles.label}>Hue</Text>
      <View
        style={styles.hueStrip}
        onLayout={(e) => {
          stripWidth.current = e.nativeEvent.layout.width;
        }}
        {...huePan.panHandlers}
      >
        {Array.from({ length: HUE_STEPS }).map((_, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={{ flex: 1, height: '100%', backgroundColor: hslToHex((i / HUE_STEPS) * 360, 1, 0.5) }}
          />
        ))}
        <View pointerEvents="none" style={[styles.hueThumb, { left: `${(hue / 360) * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 8 },
  previewRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  previewSwatch: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 12,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  previewLabel: { fontSize: 11, color: DIM, fontWeight: '600' },
  previewHex: { fontSize: 15, color: INK, fontWeight: '700', marginTop: 2 },
  addBtn: {
    backgroundColor: '#97ce4c',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  addBtnText: { color: '#0a1503', fontWeight: '700', fontSize: 14 },
  satLightSquare: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 14,
  },
  gradientRow: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  gradientCol: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'column' },
  squareThumb: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderRadius: 13,
    marginLeft: -13,
    marginTop: -13,
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 4,
  },
  label: { fontSize: 12, fontWeight: '600', color: DIM, marginBottom: 8 },
  hueStrip: { flexDirection: 'row', height: 36, borderRadius: 8, overflow: 'hidden', marginBottom: 6 },
  hueThumb: {
    position: 'absolute',
    top: -3,
    width: 6,
    height: 42,
    marginLeft: -3,
    borderRadius: 3,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#00000055',
  },
});
