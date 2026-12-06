import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { GOLD, INK, DIM, BORDER } from './theme';
import { getCurrentCoords, geocodeAddress, reverseGeocodeCoords, hasPin } from './geo';

// "Pin on the map" controls for an add/edit form. Sits right under the
// address field. onChange receives { lat, lng, foundAddress? } - or
// { lat: null, lng: null } when the pin is cleared.
export default function PinLocation({ value, address, onChange }) {
  const [busy, setBusy] = useState('');
  const pinned = hasPin(value);

  async function useMine() {
    setBusy('me');
    try {
      const c = await getCurrentCoords();
      let found = '';
      try {
        found = await reverseGeocodeCoords(c);
      } catch (e) {
        found = '';
      }
      onChange({ lat: c.lat, lng: c.lng, foundAddress: found });
    } catch (e) {
      Alert.alert('Location', (e && e.message) || 'Could not get your location.');
    }
    setBusy('');
  }

  async function fromAddress() {
    if (!address || !address.trim()) {
      Alert.alert('Add an address first', 'Type the address above, then tap this to find it on the map.');
      return;
    }
    setBusy('addr');
    try {
      const c = await geocodeAddress(address);
      if (!c) {
        Alert.alert('Not found', "Couldn't find that address. Try adding the city and state.");
      } else {
        onChange({ lat: c.lat, lng: c.lng });
      }
    } catch (e) {
      Alert.alert('Location', (e && e.message) || 'Could not look up that address.');
    }
    setBusy('');
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.btnRow}>
        <TouchableOpacity style={styles.btn} onPress={useMine} disabled={!!busy}>
          <Text style={styles.btnText}>{busy === 'me' ? 'Locating...' : '📍 Use my location'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btn} onPress={fromAddress} disabled={!!busy}>
          <Text style={styles.btnText}>{busy === 'addr' ? 'Searching...' : '🔎 Pin from address'}</Text>
        </TouchableOpacity>
      </View>
      {pinned ? (
        <View style={styles.statusRow}>
          <Text style={styles.statusText}>
            📌 Pinned ({value.lat.toFixed(4)}, {value.lng.toFixed(4)})
          </Text>
          <TouchableOpacity onPress={() => onChange({ lat: null, lng: null })}>
            <Text style={styles.clear}>Clear</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Text style={styles.hint}>Not on the map yet. Pin it to see distance and directions.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 8 },
  btnRow: { flexDirection: 'row', gap: 8 },
  btn: {
    flex: 1,
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  btnText: { color: GOLD, fontSize: 13, fontWeight: '700' },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
  },
  statusText: { color: INK, fontSize: 13 },
  clear: { color: GOLD, fontSize: 13, fontWeight: '700' },
  hint: { color: DIM, fontSize: 12, marginTop: 8 },
});
