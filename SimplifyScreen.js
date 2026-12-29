import React from 'react';
import { ScrollView, View, Text, Switch, TouchableOpacity, StyleSheet } from 'react-native';
import { shared, GOLD, INK, DIM, CARD, BORDER, INPUT_BG } from './theme';
import { SECTIONS, hideableSubs } from './navConfig';

const SECTION_TITLES = {
  home: 'Home',
  tracking: 'Tracking',
  info: 'Information',
  habits: 'Habits',
};

const KIND_ROWS = [
  { key: 'tasks', label: 'Tasks', hint: 'To-dos with a due date' },
  { key: 'anime', label: 'Anime & shows', hint: 'Each episode on the day it airs' },
  { key: 'games', label: 'Games', hint: 'Release dates' },
  { key: 'movies', label: 'Movies', hint: 'Release dates' },
  { key: 'other', label: 'Other', hint: 'Manga and anything else with a date' },
];

const VIEW_OPTIONS = [
  { key: 'month', label: 'Month' },
  { key: 'week', label: 'Week' },
  { key: 'agenda', label: 'List' },
];

// Things you rarely open - one tap hides them.
const MINIMAL_HIDDEN = ['earn', 'ads', 'information', 'recipes', 'places', 'travel', 'restaurants', 'sidequests'];

function Row({ title, hint, value, onValueChange }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#2a3a33', true: GOLD }}
        thumbColor={value ? '#f4fff0' : '#9fb3a8'}
      />
    </View>
  );
}

export default function SimplifyScreen({ prefs, updatePrefs }) {
  const hidden = prefs.hiddenSubs || {};
  const subs = hideableSubs();

  function setHidden(tab, isHidden) {
    const next = { ...hidden };
    if (isHidden) next[tab] = true;
    else delete next[tab];
    updatePrefs({ hiddenSubs: next });
  }

  return (
    <ScrollView contentContainerStyle={shared.container} showsVerticalScrollIndicator={false}>
      <Text style={shared.h1}>Simplify</Text>
      <Text style={shared.tagline}>
        Turn off what you don't use so the app only shows what matters. Nothing is deleted - your data is
        still there if you switch a screen back on.
      </Text>

      <View style={styles.presetRow}>
        <TouchableOpacity
          style={styles.presetBtn}
          onPress={() => {
            const next = {};
            MINIMAL_HIDDEN.forEach((k) => (next[k] = true));
            updatePrefs({ hiddenSubs: next });
          }}
        >
          <Text style={styles.presetText}>Minimal</Text>
          <Text style={styles.presetHint}>Core screens only</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.presetBtn} onPress={() => updatePrefs({ hiddenSubs: {} })}>
          <Text style={styles.presetText}>Show everything</Text>
          <Text style={styles.presetHint}>Bring it all back</Text>
        </TouchableOpacity>
      </View>

      {SECTIONS.filter((s) => s.key !== 'settings').map((s) => {
        const list = subs.filter((x) => x.section === s.key);
        return (
          <View key={s.key} style={shared.block}>
            <Text style={styles.sectionTitle}>{SECTION_TITLES[s.key]}</Text>
            {list.map((x) => (
              <Row
                key={x.tab}
                title={x.label}
                value={!hidden[x.tab]}
                onValueChange={(on) => setHidden(x.tab, !on)}
              />
            ))}
          </View>
        );
      })}

      <View style={shared.block}>
        <Text style={styles.sectionTitle}>Home calendar</Text>
        <Text style={styles.rowHint}>What the calendar shows when you open it. You can still flip these on the calendar itself.</Text>
        {KIND_ROWS.map((k) => (
          <Row
            key={k.key}
            title={k.label}
            hint={k.hint}
            value={!!prefs.homeKinds[k.key]}
            onValueChange={(on) => updatePrefs({ homeKinds: { ...prefs.homeKinds, [k.key]: on } })}
          />
        ))}
        <Text style={[styles.rowTitle, { marginTop: 14, marginBottom: 8 }]}>Opens on</Text>
        <View style={styles.segment}>
          {VIEW_OPTIONS.map((v) => {
            const on = prefs.homeView === v.key;
            return (
              <TouchableOpacity
                key={v.key}
                style={[styles.segBtn, on && styles.segBtnOn]}
                onPress={() => updatePrefs({ homeView: v.key })}
              >
                <Text style={[styles.segText, on && styles.segTextOn]}>{v.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={shared.block}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        <Row
          title="Task count on the Home icon"
          hint="The red number for tasks due today or overdue"
          value={!!prefs.showBadges}
          onValueChange={(on) => updatePrefs({ showBadges: on })}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { color: INK, fontSize: 16, fontWeight: '800', marginBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER,
  },
  rowTitle: { color: INK, fontSize: 15, fontWeight: '700' },
  rowHint: { color: DIM, fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  presetRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  presetBtn: {
    flex: 1,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  presetText: { color: GOLD, fontSize: 15, fontWeight: '800' },
  presetHint: { color: DIM, fontSize: 12, marginTop: 2 },
  segment: {
    flexDirection: 'row',
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
  },
  segBtn: { flex: 1, paddingVertical: 10, alignItems: 'center' },
  segBtnOn: { backgroundColor: GOLD },
  segText: { color: DIM, fontSize: 14, fontWeight: '800' },
  segTextOn: { color: '#0a1503' },
});
