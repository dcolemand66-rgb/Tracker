import React, { useEffect, useRef, useState } from 'react';
import { TouchableOpacity, Text, Alert, Animated, Easing, StyleSheet } from 'react-native';
import { INK, BORDER, INPUT_BG, ROSE } from './theme';

// The speech module is native code. If this JS is running on a build made
// BEFORE the module was added, loading it throws - so it's guarded here and
// the button explains what's needed instead of crashing the screen.
let SpeechModule = null;
try {
  SpeechModule = require('expo-speech-recognition').ExpoSpeechRecognitionModule;
} catch (e) {
  SpeechModule = null;
}

function compose(base, spoken) {
  const s = (spoken || '').trim();
  if (!s) return base;
  const b = (base || '').trimEnd();
  if (!b) return s.charAt(0).toUpperCase() + s.slice(1);
  return b + ' ' + s;
}

// Tap to talk, tap again to stop. What you say is typed into the field
// live, after whatever was already there.
//
//   <VoiceMicButton value={text} onChange={setText} />
//
// continuous = keep listening through pauses (good for longer notes).
export default function VoiceMicButton({
  value,
  onChange,
  continuous = false,
  size = 48,
  style,
  onListeningChange,
}) {
  const [listening, setListening] = useState(false);
  const pulse = useRef(new Animated.Value(1)).current;
  const valueRef = useRef(value);
  valueRef.current = value;
  const baseRef = useRef('');
  const activeRef = useRef(false); // true only while THIS button owns the mic
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  function setActive(on) {
    activeRef.current = on;
    setListening(on);
    if (onListeningChange) onListeningChange(on);
  }

  useEffect(() => {
    if (!SpeechModule) return undefined;
    const subs = [
      SpeechModule.addListener('result', (ev) => {
        if (!activeRef.current) return;
        const spoken = ev && ev.results && ev.results[0] ? ev.results[0].transcript : '';
        onChangeRef.current(compose(baseRef.current, spoken));
      }),
      SpeechModule.addListener('end', () => {
        if (activeRef.current) setActive(false);
      }),
      SpeechModule.addListener('error', (ev) => {
        if (!activeRef.current) return;
        setActive(false);
        const code = ev && ev.error;
        // Silence and a deliberate stop aren't problems worth a popup.
        if (code === 'no-speech' || code === 'aborted' || code === 'speech-timeout') return;
        if (code === 'not-allowed') {
          Alert.alert('Microphone blocked', 'Allow microphone and speech recognition for Tracker in your phone settings.');
          return;
        }
        Alert.alert('Voice typing stopped', (ev && ev.message) || 'Something went wrong listening. Try again.');
      }),
    ];
    return () => {
      subs.forEach((s) => s && s.remove && s.remove());
      if (activeRef.current) {
        try {
          SpeechModule.abort();
        } catch (e) {}
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gentle pulse while listening so it's obvious the mic is live.
  useEffect(() => {
    if (!listening) {
      pulse.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 550, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 550, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);

  async function toggle() {
    if (!SpeechModule) {
      Alert.alert(
        'Voice typing needs a new build',
        'The microphone feature was added after this version of the app was built. Rebuild the development app once (npx expo run:android, or an EAS development build) and it will work.'
      );
      return;
    }
    if (listening) {
      try {
        SpeechModule.stop();
      } catch (e) {
        setActive(false);
      }
      return;
    }
    try {
      const perm = await SpeechModule.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone needed', 'Allow microphone and speech recognition for Tracker to type by voice.');
        return;
      }
      baseRef.current = (valueRef.current || '').trim();
      setActive(true);
      SpeechModule.start({
        lang: 'en-US',
        interimResults: true,
        continuous,
        addsPunctuation: continuous,
      });
    } catch (e) {
      setActive(false);
      Alert.alert('Could not start listening', (e && e.message) || 'Try again.');
    }
  }

  return (
    <Animated.View style={{ transform: [{ scale: pulse }] }}>
      <TouchableOpacity
        onPress={toggle}
        activeOpacity={0.8}
        accessibilityLabel={listening ? 'Stop voice typing' : 'Start voice typing'}
        style={[
          styles.btn,
          { width: size, height: size, borderRadius: size > 40 ? 14 : size / 2 },
          listening && styles.btnOn,
          style,
        ]}
      >
        <Text style={[styles.icon, { fontSize: size > 40 ? 20 : 16 }]}>{listening ? '⏹' : '🎙️'}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: INPUT_BG,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOn: { backgroundColor: ROSE, borderColor: ROSE },
  icon: { color: INK },
});
