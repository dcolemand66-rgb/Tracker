import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'app_prefs_v1';

export const DEFAULT_PREFS = {
  // { [tabKey]: true } - chips hidden from their section (Settings > Simplify)
  hiddenSubs: {},
  // What the Home calendar shows by default
  homeKinds: { tasks: true, anime: true, games: true, movies: true, other: true },
  // Red count on the Home icon for tasks that are due / overdue
  showBadges: true,
  // Home calendar: which view it opens on
  homeView: 'month', // 'month' | 'week' | 'agenda'
};

// Small, separate store for "how I want the app to look" so it doesn't
// touch (or risk) the big data save.
export function useAppPrefs() {
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!alive) return;
        if (raw) {
          try {
            const saved = JSON.parse(raw);
            setPrefs({
              ...DEFAULT_PREFS,
              ...saved,
              hiddenSubs: { ...DEFAULT_PREFS.hiddenSubs, ...(saved.hiddenSubs || {}) },
              homeKinds: { ...DEFAULT_PREFS.homeKinds, ...(saved.homeKinds || {}) },
            });
          } catch (e) {}
        }
        setReady(true);
      })
      .catch(() => setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const update = useCallback((patch) => {
    setPrefs((prev) => {
      const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  return [prefs, update, ready];
}
