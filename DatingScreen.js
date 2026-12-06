import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, Modal, StyleSheet } from 'react-native';
import PlacesScreen from './PlacesScreen';
import RestaurantsScreen from './RestaurantsScreen';
import PlacesMap from './PlacesMap';
import DateCard from './DateCard';
import { shared, GOLD, INK, DIM, CARD, BORDER } from './theme';
import { matchesLocation, locationOptions, filterLabel, dishesOf } from './placeKit';
import {
  useMyLocation,
  hasPin,
  distanceMiles,
  geocodeAddress,
} from './geo';

const NOOP = () => {};
const NONE = [];

// Dating = date spots and restaurants in one place, with a map, GPS, a
// city/state filter, and 3D cards that flip over for the video and details.
export default function DatingScreen({
  datingPlaces,
  setDatingPlaces,
  restaurants,
  setRestaurants,
  initialSegment,
}) {
  const [segment, setSegment] = useState(initialSegment || 'all');
  // What a child screen should do next: { kind, id, mode: 'open'|'edit'|'dish'|'dishAdd', dishId? }
  const [openTarget, setOpenTarget] = useState(null);
  const [pinning, setPinning] = useState('');
  const [locFilter, setLocFilter] = useState({ state: '', city: '' });
  const [filterOpen, setFilterOpen] = useState(false);
  const [expandedState, setExpandedState] = useState('');
  const { me, status, refresh } = useMyLocation({ auto: true });

  const places = datingPlaces || NONE;
  const rests = restaurants || NONE;

  const raw = [
    ...places.map((p) => ({
      key: 'p' + p.id,
      kind: 'place',
      id: p.id,
      source: p,
      name: p.name,
      address: p.location || '',
      lat: p.lat,
      lng: p.lng,
    })),
    ...rests.map((r) => ({
      key: 'r' + r.id,
      kind: 'restaurant',
      id: r.id,
      source: r,
      name: r.name,
      address: r.address || '',
      lat: r.lat,
      lng: r.lng,
    })),
  ].map((it) => ({ ...it, dist: me && hasPin(it) ? distanceMiles(me, it) : null }));

  // Nearest first when we know where you are, otherwise A to Z.
  const items = [...raw].sort((a, b) => {
    if (me) {
      if (a.dist != null && b.dist != null) return a.dist - b.dist;
      if (a.dist != null) return -1;
      if (b.dist != null) return 1;
    }
    return (a.name || '').localeCompare(b.name || '');
  });

  // The location filter applies to every tab.
  const filterActive = !!(locFilter.state || locFilter.city);
  const visible = items.filter((it) => matchesLocation(it.kind, it.source, locFilter));
  const options = locationOptions(items.map((it) => ({ kind: it.kind, item: it.source })));

  const pinnedCount = visible.filter(hasPin).length;
  const pinnable = items.filter((it) => !hasPin(it) && it.address.trim());

  // Anything with an address but no pin gets looked up automatically, so a
  // place you've added just shows up on the map. Each address is tried once
  // per visit (editing the address tries it again).
  const autoTried = useRef(new Set());
  const autoRunning = useRef(false);
  const alive = useRef(true);
  const [autoStatus, setAutoStatus] = useState('');
  const pinnableKey = pinnable.map((it) => it.key + '|' + it.address).join(';');

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (autoRunning.current) return;
    const todo = pinnable.filter((it) => !autoTried.current.has(it.key + '|' + it.address));
    if (todo.length === 0) return;
    autoRunning.current = true;
    (async () => {
      let failed = 0;
      for (const it of todo) {
        autoTried.current.add(it.key + '|' + it.address);
        if (alive.current) setAutoStatus('Finding ' + it.name + ' on the map...');
        try {
          const c = await geocodeAddress(it.address);
          if (c) applyPin(it, c);
          else failed++;
        } catch (e) {
          failed++;
        }
      }
      autoRunning.current = false;
      if (alive.current) {
        setAutoStatus(failed ? failed + (failed === 1 ? " spot couldn't be found - check its address." : " spots couldn't be found - check their addresses.") : '');
      }
    })();
  }, [pinnableKey]);

  function openItem(it) {
    setOpenTarget({ kind: it.kind, id: it.id, mode: 'open' });
    setSegment(it.kind === 'place' ? 'places' : 'restaurants');
  }

  // "Edit" / dish actions on a card jump to the tab that owns that editor.
  function jumpEdit(kind, item) {
    setOpenTarget({ kind, id: item.id, mode: 'edit' });
    setSegment(kind === 'place' ? 'places' : 'restaurants');
  }
  function jumpAddDish(item) {
    setOpenTarget({ kind: 'restaurant', id: item.id, mode: 'dishAdd' });
    setSegment('restaurants');
  }
  function jumpEditDish(item, dish) {
    setOpenTarget({ kind: 'restaurant', id: item.id, mode: 'dish', dishId: dish.id });
    setSegment('restaurants');
  }

  function toggleVisited(p) {
    setDatingPlaces((prev) => (prev || []).map((x) => (x.id === p.id ? { ...x, visited: !x.visited } : x)));
  }
  function toggleFavorite(r, d) {
    setRestaurants((prev) =>
      (prev || []).map((x) =>
        x.id === r.id
          ? { ...x, dishes: dishesOf(x).map((y) => (y.id === d.id ? { ...y, favorite: !y.favorite } : y)) }
          : x
      )
    );
  }

  function applyPin(it, c) {
    if (it.kind === 'place') {
      setDatingPlaces((prev) => (prev || []).map((p) => (p.id === it.id ? { ...p, lat: c.lat, lng: c.lng } : p)));
    } else {
      setRestaurants((prev) => (prev || []).map((r) => (r.id === it.id ? { ...r, lat: c.lat, lng: c.lng } : r)));
    }
  }

  async function pinAll() {
    const todo = pinnable;
    let done = 0;
    let failed = 0;
    for (let i = 0; i < todo.length; i++) {
      setPinning('Pinning ' + (i + 1) + ' of ' + todo.length + '...');
      try {
        const c = await geocodeAddress(todo[i].address);
        if (c) {
          applyPin(todo[i], c);
          done++;
        } else {
          failed++;
        }
      } catch (e) {
        failed++;
      }
    }
    setPinning('');
    Alert.alert(
      'Done',
      'Pinned ' + done + '.' + (failed ? ' ' + failed + " couldn't be found - open them and check the address." : '')
    );
  }

  async function onLocationPress() {
    const r = await refresh();
    if (r.error) Alert.alert('Location', r.error);
  }

  const locLabel =
    status === 'locating' ? 'Locating...' : status === 'ok' ? '📍 Near you ↻' : '📍 Enable location';

  const markers = visible.filter(hasPin).map((it) => ({
    id: it.id,
    kind: it.kind,
    name: it.name,
    sub: it.kind === 'restaurant' ? [it.source.cuisine, it.source.priceTier].filter(Boolean).join(' · ') : it.address,
    dist: it.dist,
    lat: it.lat,
    lng: it.lng,
  }));

  const counts = {
    all: visible.length,
    places: visible.filter((it) => it.kind === 'place').length,
    restaurants: visible.filter((it) => it.kind === 'restaurant').length,
  };

  const tgt = openTarget;
  const placeOpenId = tgt && tgt.kind === 'place' && tgt.mode === 'open' ? tgt.id : null;
  const placeEditId = tgt && tgt.kind === 'place' && tgt.mode === 'edit' ? tgt.id : null;
  const restOpenId = tgt && tgt.kind === 'restaurant' && tgt.mode === 'open' ? tgt.id : null;
  const restEditId = tgt && tgt.kind === 'restaurant' && tgt.mode === 'edit' ? tgt.id : null;
  const restDish =
    tgt && tgt.kind === 'restaurant' && (tgt.mode === 'dish' || tgt.mode === 'dishAdd')
      ? { id: tgt.id, dishId: tgt.dishId, add: tgt.mode === 'dishAdd' }
      : null;

  function chooseFilter(next, close) {
    setLocFilter(next);
    if (close) setFilterOpen(false);
  }

  function renderAll() {
    return (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={styles.caption}>
          {visible.length === 0
            ? items.length === 0
              ? 'Nothing saved yet'
              : 'Nothing in ' + filterLabel(locFilter)
            : pinnedCount + ' of ' + visible.length + ' on the map' + (me ? ' - nearest first' : '')}
        </Text>

        {pinnable.length > 0 && !filterActive ? (
          <TouchableOpacity style={styles.pinAll} onPress={pinAll} disabled={!!pinning}>
            <Text style={styles.pinAllText}>
              {pinning || '📍 Pin ' + pinnable.length + (pinnable.length === 1 ? ' spot' : ' spots') + ' from their addresses'}
            </Text>
          </TouchableOpacity>
        ) : null}

        {items.length === 0 ? (
          <View style={shared.block}>
            <Text style={shared.tagline}>
              Add date spots under Places and restaurants under Restaurants. They all show up here.
            </Text>
          </View>
        ) : (
          visible.map((it) => (
            <DateCard
              key={it.key}
              kind={it.kind}
              item={it.source}
              emoji="💕"
              showKind
              myLocation={me}
              onEdit={(x) => jumpEdit(it.kind, x)}
              onToggleVisited={it.kind === 'place' ? toggleVisited : undefined}
              onAddDish={it.kind === 'restaurant' ? jumpAddDish : undefined}
              onEditDish={it.kind === 'restaurant' ? jumpEditDish : undefined}
              onToggleFavorite={it.kind === 'restaurant' ? toggleFavorite : undefined}
            />
          ))
        )}
      </ScrollView>
    );
  }

  function renderFilterSheet() {
    const total = items.filter((it) => it.address.trim()).length;
    return (
      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Filter by location</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.opt, !filterActive && styles.optOn]}
                onPress={() => chooseFilter({ state: '', city: '' }, true)}
              >
                <Text style={[styles.optText, !filterActive && styles.optTextOn]}>All locations</Text>
                <Text style={styles.optCount}>{items.length}</Text>
              </TouchableOpacity>

              {options.length === 0 ? (
                <Text style={styles.sheetHint}>
                  Cities and states come from your saved addresses ({total} so far). Add an address with a
                  city and state, like "Katy, TX 77450", to filter by it.
                </Text>
              ) : null}

              {options.map((o) => {
                const stateOn = locFilter.state === o.state && !locFilter.city;
                const open = expandedState === o.state || locFilter.state === o.state;
                return (
                  <View key={o.state}>
                    <TouchableOpacity
                      style={[styles.opt, stateOn && styles.optOn]}
                      onPress={() => {
                        setExpandedState(o.state);
                        chooseFilter({ state: o.state, city: '' }, false);
                      }}
                    >
                      <Text style={[styles.optText, stateOn && styles.optTextOn]}>{o.state}</Text>
                      <Text style={styles.optCount}>
                        {o.count} {open ? '▴' : '▾'}
                      </Text>
                    </TouchableOpacity>
                    {open
                      ? o.cities.map((c) => {
                          const cityOn = locFilter.state === o.state && locFilter.city === c.city;
                          return (
                            <TouchableOpacity
                              key={c.city}
                              style={[styles.opt, styles.optCity, cityOn && styles.optOn]}
                              onPress={() => chooseFilter({ state: o.state, city: c.city }, true)}
                            >
                              <Text style={[styles.optText, cityOn && styles.optTextOn]}>{c.city}</Text>
                              <Text style={styles.optCount}>{c.count}</Text>
                            </TouchableOpacity>
                          );
                        })
                      : null}
                  </View>
                );
              })}
            </ScrollView>
            <TouchableOpacity style={styles.doneBtn} onPress={() => setFilterOpen(false)}>
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Text style={shared.h1}>Dating</Text>
        <TouchableOpacity style={styles.locChip} onPress={onLocationPress}>
          <Text style={styles.locChipText}>{locLabel}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillScroll} contentContainerStyle={styles.pillBar}>
        {[
          { key: 'all', label: 'All' },
          { key: 'places', label: 'Places' },
          { key: 'restaurants', label: 'Restaurants' },
          { key: 'map', label: '🗺️ Map' },
        ].map((s) => {
          const active = segment === s.key;
          return (
            <TouchableOpacity
              key={s.key}
              style={[styles.pill, active && styles.pillActive]}
              onPress={() => setSegment(s.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                {s.label}
                {counts[s.key] != null ? ' ' + counts[s.key] : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, filterActive && styles.filterChipOn]}
          onPress={() => setFilterOpen(true)}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterChipText, filterActive && styles.filterChipTextOn]}>
            📍 {filterLabel(locFilter)} ▾
          </Text>
        </TouchableOpacity>
        {filterActive ? (
          <TouchableOpacity onPress={() => setLocFilter({ state: '', city: '' })} style={styles.filterClear}>
            <Text style={styles.filterClearText}>✕ Clear</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {segment === 'all' ? renderAll() : null}

      {segment === 'places' ? (
        <PlacesScreen
          datingPlaces={datingPlaces || NONE}
          setDatingPlaces={setDatingPlaces}
          travelPlaces={NONE}
          setTravelPlaces={NOOP}
          initialKind="dating"
          hideTitle
          myLocation={me}
          locationFilter={locFilter}
          openId={placeOpenId}
          editId={placeEditId}
          onOpened={() => setOpenTarget(null)}
        />
      ) : null}

      {segment === 'restaurants' ? (
        <RestaurantsScreen
          restaurants={restaurants || NONE}
          setRestaurants={setRestaurants}
          hideTitle
          myLocation={me}
          locationFilter={locFilter}
          openId={restOpenId}
          editId={restEditId}
          dishTarget={restDish}
          onOpened={() => setOpenTarget(null)}
        />
      ) : null}

      {segment === 'map' ? (
        <View style={{ flex: 1 }}>
          {autoStatus ? (
            <Text style={styles.mapNote}>{autoStatus}</Text>
          ) : visible.length - pinnedCount > 0 ? (
            <TouchableOpacity onPress={pinnable.length > 0 ? pinAll : undefined} activeOpacity={0.7}>
              <Text style={styles.mapNote}>
                {visible.length - pinnedCount} not on the map yet.{' '}
                {pinnable.length > 0
                  ? 'Tap to try pinning from their addresses.'
                  : 'Edit them and add an address to pin them.'}
              </Text>
            </TouchableOpacity>
          ) : null}
          <PlacesMap markers={markers} me={me} onOpen={openItem} />
        </View>
      ) : null}

      {renderFilterSheet()}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  locChip: { borderWidth: 1, borderColor: GOLD, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  locChipText: { color: GOLD, fontSize: 12, fontWeight: '800' },
  pillScroll: { flexGrow: 0, flexShrink: 0 },
  pillBar: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
  pill: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER },
  pillActive: { backgroundColor: GOLD, borderColor: GOLD },
  pillText: { color: INK, fontSize: 13, fontWeight: '600' },
  pillTextActive: { color: '#0a1503', fontWeight: '800' },

  filterRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 10 },
  filterChip: { borderWidth: 1, borderColor: BORDER, backgroundColor: CARD, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7 },
  filterChipOn: { borderColor: GOLD, backgroundColor: 'rgba(151,206,76,0.14)' },
  filterChipText: { color: INK, fontSize: 13, fontWeight: '700' },
  filterChipTextOn: { color: GOLD, fontWeight: '800' },
  filterClear: { paddingHorizontal: 12, paddingVertical: 7 },
  filterClearText: { color: DIM, fontSize: 13, fontWeight: '700' },

  body: { padding: 16, paddingTop: 4, paddingBottom: 140 },
  caption: { color: DIM, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 12 },
  pinAll: { borderWidth: 1, borderColor: GOLD, borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginBottom: 14 },
  pinAllText: { color: GOLD, fontSize: 13, fontWeight: '800' },
  mapNote: { color: DIM, fontSize: 12, paddingHorizontal: 16, paddingBottom: 8 },

  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: CARD,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 30,
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: BORDER,
  },
  sheetTitle: { color: INK, fontSize: 20, fontWeight: '800', marginBottom: 12 },
  sheetHint: { color: DIM, fontSize: 13, lineHeight: 19, paddingVertical: 12 },
  opt: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optCity: { marginLeft: 18 },
  optOn: { backgroundColor: 'rgba(151,206,76,0.14)', borderColor: GOLD },
  optText: { color: INK, fontSize: 16, fontWeight: '700' },
  optTextOn: { color: GOLD },
  optCount: { color: DIM, fontSize: 14, fontWeight: '800' },
  doneBtn: { backgroundColor: GOLD, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  doneBtnText: { color: '#0a1503', fontSize: 16, fontWeight: '800' },
});
