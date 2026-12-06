import React, { createContext, useContext, useState } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import ColorWheelPicker from './ColorWheelPicker';
import { INK, DIM, CARD, BORDER, GOLD } from './theme';

// The one place every "pick a color" row in the app comes from. It shows the
// screen's own palette, then every custom color saved in Settings, then a "+"
// that opens the color picker right there - so a color you make anywhere
// shows up everywhere, and you never have to leave to add one.
//
// App.js provides { colors, add } through this context.
export const CustomColorsContext = createContext({ colors: [], add: () => {} });

export default function ColorChoices({ palette, value, onChange }) {
  const { colors, add } = useContext(CustomColorsContext);
  const [pickerOpen, setPickerOpen] = useState(false);
  const base = palette || [];
  const extras = (colors || []).filter((c) => !base.includes(c));

  return (
    <View style={styles.row}>
      {[...base, ...extras].map((c) => (
        <TouchableOpacity
          key={c}
          style={[styles.dot, { backgroundColor: c }, value === c && styles.dotSel]}
          onPress={() => onChange(c)}
        />
      ))}
      <TouchableOpacity style={[styles.dot, styles.addDot]} onPress={() => setPickerOpen(true)}>
        <Text style={styles.addText}>+</Text>
      </TouchableOpacity>

      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <Text style={styles.title}>New color</Text>
            <ColorWheelPicker
              onPick={(hex) => {
                add(hex);
                onChange(hex);
                setPickerOpen(false);
              }}
            />
            <TouchableOpacity style={styles.cancel} onPress={() => setPickerOpen(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  dot: { width: 34, height: 34, borderRadius: 17, marginRight: 10, marginBottom: 10 },
  dotSel: { borderWidth: 3, borderColor: INK },
  addDot: { borderWidth: 1, borderColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  addText: { color: GOLD, fontSize: 20, fontWeight: '700', marginTop: -2 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: CARD,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
    borderWidth: 1,
    borderColor: BORDER,
  },
  title: { color: INK, fontSize: 18, fontWeight: '700', marginBottom: 14 },
  cancel: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { color: DIM, fontSize: 14 },
});
