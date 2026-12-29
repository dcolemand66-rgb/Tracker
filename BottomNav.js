import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { GOLD, DIM, INK, BORDER } from './theme';
import { SECTIONS } from './navConfig';

function NavButton({ section, active, badge, onPress }) {
  const pop = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: active ? 1 : 0, friction: 6, tension: 140, useNativeDriver: true }).start();
  }, [active, pop]);
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const lift = pop.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });

  return (
    <TouchableOpacity style={styles.btn} onPress={onPress} activeOpacity={0.7} accessibilityLabel={section.label}>
      <View style={[styles.indicator, active && styles.indicatorOn]} />
      <Animated.View style={{ transform: [{ scale }, { translateY: lift }] }}>
        <MaterialCommunityIcons name={section.icon} size={26} color={active ? GOLD : DIM} />
        {badge > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Text style={[styles.label, active && styles.labelOn]} numberOfLines={1}>
        {section.label}
      </Text>
    </TouchableOpacity>
  );
}

// Five icons along the bottom. `badges` is { sectionKey: count }.
export default function BottomNav({ active, onSelect, badges }) {
  return (
    <View style={styles.bar}>
      {SECTIONS.map((s) => (
        <NavButton
          key={s.key}
          section={s}
          active={active === s.key}
          badge={(badges && badges[s.key]) || 0}
          onPress={() => onSelect(s.key)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: '#0a120f',
    borderTopWidth: 1,
    borderTopColor: BORDER,
    paddingTop: 2,
    paddingBottom: 4,
  },
  btn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 4 },
  indicator: { position: 'absolute', top: -2, width: 26, height: 3, borderRadius: 2, backgroundColor: 'transparent' },
  indicatorOn: { backgroundColor: GOLD },
  label: { color: DIM, fontSize: 10.5, fontWeight: '700', marginTop: 3 },
  labelOn: { color: INK },
  badge: {
    position: 'absolute',
    top: -4,
    right: -9,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: '#ea5a5f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },
});
