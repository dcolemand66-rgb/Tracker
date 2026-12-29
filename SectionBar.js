import React from 'react';
import { ScrollView, TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { GOLD, DIM, BORDER, INPUT_BG } from './theme';

// The row of chips at the top of a section (Calendar | Tasks | Today,
// Tracker | Finished, Money | Buylist | ...). Hidden when a section only
// has one screen left to show.
export default function SectionBar({ subs, activeTab, onSelect }) {
  if (!subs || subs.length <= 1) return null;
  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {subs.map((s) => {
          const on = s.tab === activeTab;
          return (
            <TouchableOpacity
              key={s.tab}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => onSelect(s.tab)}
              activeOpacity={0.8}
            >
              <Text style={[styles.text, on && styles.textOn]}>{s.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 8, paddingBottom: 2 },
  row: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: INPUT_BG,
    borderWidth: 1,
    borderColor: BORDER,
  },
  chipOn: { backgroundColor: GOLD, borderColor: GOLD },
  text: { color: DIM, fontSize: 13.5, fontWeight: '800' },
  textOn: { color: '#0a1503' },
});
