import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { GOLD, ROSE, INK } from './theme';

// A slim bar under the header on every screen while something is overdue or
// due today, so tasks can't be forgotten just because you left the Calendar.
// The X hides it until the numbers change (e.g. a new task becomes due).
export default function TaskBanner({ counts, hidden, onPress }) {
  const [dismissedKey, setDismissedKey] = useState('');
  const total = counts.overdue + counts.today;
  const key = counts.overdue + '-' + counts.today;
  if (hidden || total === 0 || dismissedKey === key) return null;

  const late = counts.overdue > 0;
  const text = late
    ? '⚠️ ' + counts.overdue + ' overdue' + (counts.today > 0 ? ' · ' + counts.today + ' due today' : '')
    : '📝 ' + counts.today + (counts.today === 1 ? ' task' : ' tasks') + ' due today';

  return (
    <View style={[styles.bar, late ? styles.barLate : styles.barToday]}>
      <TouchableOpacity style={{ flex: 1 }} onPress={onPress} activeOpacity={0.8}>
        <Text style={[styles.text, { color: late ? ROSE : GOLD }]} numberOfLines={1}>
          {text}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onPress} style={styles.openBtn}>
        <Text style={[styles.openText, { color: late ? ROSE : GOLD }]}>Open ›</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => setDismissedKey(key)} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Text style={styles.closeText}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  barToday: { backgroundColor: 'rgba(151,206,76,0.14)', borderBottomColor: 'rgba(151,206,76,0.4)' },
  barLate: { backgroundColor: 'rgba(234,90,95,0.16)', borderBottomColor: 'rgba(234,90,95,0.45)' },
  text: { fontSize: 13, fontWeight: '800' },
  openBtn: { paddingHorizontal: 10 },
  openText: { fontSize: 13, fontWeight: '800' },
  closeBtn: { paddingLeft: 6 },
  closeText: { color: INK, opacity: 0.55, fontSize: 14 },
});
