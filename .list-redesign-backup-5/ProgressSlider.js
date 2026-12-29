import React, { useRef, useState } from 'react';
import { View, PanResponder, StyleSheet } from 'react-native';

const THUMB = 18;
const HIT_H = 34;

// A drag-to-set progress bar: slide a finger along it and the number
// follows live; tap anywhere on it to jump there. Nothing is saved while
// you drag - onLive fires continuously so the row can show the number
// moving, and onCommit fires once, when you let go.
//
// A vertical swipe that starts on the bar is handed back to the list, so
// it never traps scrolling (onLive is reset to the starting value then).
export default function ProgressSlider({ value, total, color, onLive, onCommit }) {
  const [width, setWidth] = useState(0);
  const live = useRef({});
  live.current = { value, total, width, onLive, onCommit };
  const g = useRef({ x0: 0, start: 0, last: 0, dragging: false }).current;

  function valueAt(x) {
    const { total: t, width: w } = live.current;
    const usable = Math.max(1, w - THUMB);
    const ratio = Math.min(1, Math.max(0, (x - THUMB / 2) / usable));
    return Math.round(ratio * t);
  }

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => true,
      onPanResponderGrant: (e) => {
        g.x0 = e.nativeEvent.locationX;
        g.start = live.current.value;
        g.last = live.current.value;
        g.dragging = false;
      },
      onPanResponderMove: (e, s) => {
        if (!g.dragging && Math.abs(s.dx) < 4) return;
        g.dragging = true;
        const v = valueAt(g.x0 + s.dx);
        if (v !== g.last) {
          g.last = v;
          live.current.onLive(v);
        }
      },
      onPanResponderRelease: (e, s) => {
        let v = g.last;
        if (!g.dragging) {
          // A tap: jump to where the finger landed (unless it was really a
          // small wobble of a scroll gesture).
          if (Math.abs(s.dx) > 8 || Math.abs(s.dy) > 8) return;
          v = valueAt(g.x0);
        }
        g.dragging = false;
        if (v !== live.current.value) live.current.onLive(v);
        if (v !== g.start) live.current.onCommit(v);
      },
      onPanResponderTerminate: () => {
        if (g.dragging && g.last !== g.start) live.current.onLive(g.start);
        g.dragging = false;
      },
    })
  ).current;

  const usable = Math.max(1, width - THUMB);
  const ratio = total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;
  const thumbLeft = ratio * usable;

  return (
    <View
      style={styles.hit}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      {...pan.panHandlers}
    >
      <View style={styles.track} pointerEvents="none">
        <View style={[styles.fill, { width: thumbLeft + THUMB / 2, backgroundColor: color }]} />
      </View>
      <View
        pointerEvents="none"
        style={[styles.thumb, { left: thumbLeft, backgroundColor: color, borderColor: '#0b1411' }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { flex: 1, height: HIT_H, justifyContent: 'center' },
  track: {
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 4 },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 2,
    top: (HIT_H - THUMB) / 2,
  },
});
