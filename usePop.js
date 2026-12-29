import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

// A little "pop" whenever a number goes UP: the row bounces and a +N
// floats off it. Works no matter where the change came from (slider,
// counter sheet, calendar...), because it just watches the value.
export default function usePopOnIncrease(value) {
  const prev = useRef(value);
  const anim = useRef(new Animated.Value(0)).current;
  const [delta, setDelta] = useState(0);

  useEffect(() => {
    if (value > prev.current) {
      setDelta(value - prev.current);
      anim.setValue(0);
      Animated.timing(anim, { toValue: 1, duration: 750, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    prev.current = value;
  }, [value, anim]);

  return {
    delta,
    scale: anim.interpolate({ inputRange: [0, 0.18, 1], outputRange: [1, 1.035, 1] }),
    floatY: anim.interpolate({ inputRange: [0, 1], outputRange: [4, -20] }),
    floatOpacity: anim.interpolate({ inputRange: [0, 0.12, 0.75, 1], outputRange: [0, 1, 1, 0] }),
  };
}
