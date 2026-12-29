import React, { useRef, useState } from 'react';
import { View, PanResponder, StyleSheet, Vibration } from 'react-native';

const THUMB = 20;
const HIT_H = 36;
const GRAB = 26; // how far from the handle's centre a touch still counts as grabbing it
const HOLD_MS = 260; // how long you hold the handle before it unlocks

// A drag-to-set progress bar that can't be changed by accident.
//
//   - Only the round handle responds. Touching the bar itself does nothing
//     (no tap-to-jump), so scrolling past or tapping a row never moves it.
//   - Press and HOLD the handle for a moment: it buzzes, grows, and
//     unlocks. Only then does dragging change the value.
//   - Move your finger before it unlocks and nothing happens at all.
//
// onLive fires continuously while dragging (so the row shows the number
// moving); onCommit fires once, when you let go.
export default function ProgressSlider({ value, total, color, onLive, onCommit }) {
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(false);
  const live = useRef({});
  live.current = { value, total, width, onLive, onCommit };
  const g = useRef({ startCenter: 0, start: 0, last: 0, active: false, cancelled: false, timer: null }).current;

  function thumbCenter() {
    const { total: t, width: w, value: v } = live.current;
    const usable = Math.max(1, w - THUMB);
    const ratio = t > 0 ? Math.min(1, Math.max(0, v / t)) : 0;
    return ratio * usable + THUMB / 2;
  }

  function valueAt(x) {
    const { total: t, width: w } = live.current;
    const usable = Math.max(1, w - THUMB);
    const ratio = Math.min(1, Math.max(0, (x - THUMB / 2) / usable));
    return Math.round(ratio * t);
  }

  function clearTimer() {
    if (g.timer) {
      clearTimeout(g.timer);
      g.timer = null;
    }
  }

  const pan = useRef(
    PanResponder.create({
      // Only claim touches that land on the handle itself.
      onStartShouldSetPanResponder: (e) => Math.abs(e.nativeEvent.locationX - thumbCenter()) <= GRAB,
      // Until it's unlocked the list may take over (vertical scroll).
      onPanResponderTerminationRequest: () => !g.active,
      onPanResponderGrant: () => {
        g.startCenter = thumbCenter();
        g.start = live.current.value;
        g.last = live.current.value;
        g.active = false;
        g.cancelled = false;
        clearTimer();
        g.timer = setTimeout(() => {
          g.timer = null;
          if (g.cancelled) return;
          g.active = true;
          setActive(true);
          Vibration.vibrate(15);
        }, HOLD_MS);
      },
      onPanResponderMove: (e, s) => {
        if (!g.active) {
          // Moved before the hold finished: this was a swipe or a stray
          // touch, not a deliberate grab.
          if (Math.abs(s.dx) > 8 || Math.abs(s.dy) > 8) {
            g.cancelled = true;
            clearTimer();
          }
          return;
        }
        const v = valueAt(g.startCenter + s.dx);
        if (v !== g.last) {
          g.last = v;
          live.current.onLive(v);
        }
      },
      onPanResponderRelease: () => {
        clearTimer();
        if (g.active && g.last !== g.start) live.current.onCommit(g.last);
        g.active = false;
        setActive(false);
      },
      onPanResponderTerminate: () => {
        clearTimer();
        if (g.active && g.last !== g.start) live.current.onLive(g.start);
        g.active = false;
        setActive(false);
      },
    })
  ).current;

  const usable = Math.max(1, width - THUMB);
  const ratio = total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;
  const thumbLeft = ratio * usable;

  return (
    <View style={styles.hit} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}>
      <View style={[styles.track, active && styles.trackActive]} pointerEvents="none">
        <View
          style={[
            styles.fill,
            { width: thumbLeft + THUMB / 2, backgroundColor: color, opacity: active ? 1 : 0.75 },
          ]}
        />
      </View>
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          { left: thumbLeft, backgroundColor: active ? '#fff' : color, borderColor: active ? color : '#0b1411' },
          active && styles.thumbActive,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { flex: 1, height: HIT_H, justifyContent: 'center' },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
  },
  trackActive: { height: 8, borderRadius: 4 },
  fill: { height: '100%', borderRadius: 4 },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 2,
    top: (HIT_H - THUMB) / 2,
  },
  thumbActive: { transform: [{ scale: 1.4 }], borderWidth: 3 },
});
