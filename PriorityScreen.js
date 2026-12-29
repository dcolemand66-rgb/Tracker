import React from 'react';
import { ScrollView, View, Text, TouchableOpacity, Image, StyleSheet, Alert } from 'react-native';
import { shared, GOLD, INK, DIM, BORDER } from './theme';
import { catLabel } from './trackerMath';

function formatCompletedDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Finished archive. The "fastest to finish" ranking that used to sit
// above this moved into the Tracker list itself (Sort: Priority), so
// there's no second tab to check before knowing what to pick up next.
export default function PriorityScreen({ habits, items, categories, setItems, onOpenHabit, onOpenTrackerItem }) {
  const finishedItems = (items || [])
    .filter((it) => it.archived)
    .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

  function restoreItem(item) {
    if (!setItems) return;
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, archived: false, completedAt: null } : it))
    );
  }

  function deleteArchivedItem(item) {
    if (!setItems) return;
    setItems((prev) => prev.filter((it) => it.id !== item.id));
  }

  function onLongPressFinished(item) {
    Alert.alert(item.title, 'What would you like to do?', [
      { text: 'Restore', onPress: () => restoreItem(item) },
      { text: 'Delete', style: 'destructive', onPress: () => deleteArchivedItem(item) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={shared.container}>
      <Text style={shared.h1}>🏁 Finished</Text>
      <Text style={shared.tagline}>
        Everything you've completed. Priority ranking now lives right in the Tracker.
      </Text>

      <View style={shared.block}>
        <View style={shared.blockHead}>
          <Text style={shared.blockTitle}>Completed</Text>
        </View>
        {finishedItems.length === 0 ? (
          <Text style={shared.tagline}>
            Nothing finished yet. Mark something done on the Tracker and it'll land here.
          </Text>
        ) : (
          <>
            <Text style={[shared.tagline, { marginBottom: 6 }]}>
              Press and hold a title for Restore or Delete.
            </Text>
            {finishedItems.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.row}
                onPress={() => onOpenTrackerItem && onOpenTrackerItem(item.id)}
                onLongPress={() => onLongPressFinished(item)}
                delayLongPress={350}
              >
                <View style={styles.thumb}>
                  {item.image ? (
                    <Image source={{ uri: item.image }} style={styles.thumbImg} resizeMode="cover" />
                  ) : (
                    <Text style={styles.thumbLetter}>{(item.title || '?').charAt(0).toUpperCase()}</Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{item.title}</Text>
                  <Text style={styles.rowSub}>{catLabel(categories || [], item.category)}</Text>
                </View>
                <Text style={styles.finishedDate}>{formatCompletedDate(item.completedAt)}</Text>
              </TouchableOpacity>
            ))}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#0b1411',
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 12,
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbLetter: { color: GOLD, fontSize: 16, fontWeight: '800' },
  rowTitle: { color: INK, fontSize: 15, fontWeight: '700' },
  rowSub: { color: DIM, fontSize: 12, marginTop: 2 },
  badge: {
    backgroundColor: '#0b1411',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginLeft: 10,
  },
  badgeText: { color: GOLD, fontSize: 12, fontWeight: '700' },
  finishedDate: { color: '#4fb894', fontSize: 11.5, fontWeight: '700', marginLeft: 10 },
});
