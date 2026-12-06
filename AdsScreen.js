import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { GOLD, ROSE, INK, DIM, CARD, BORDER } from './theme';

// The Ads tab: tap "Watch an ad", a rewarded video plays, and you are credited
// points when it finishes.
//
// TEST ADS ONLY. This uses Google's public test ad unit, which shows clearly
// labelled sample ads and never pays anything - on purpose. Playing live ads
// to the person who owns the ad account is invalid traffic: the ad network
// closes the account and withholds earnings. Live ad units belong in a version
// that real users, not the owner, are watching.
//
// Rewarded ads are always started by a tap (never auto-played), with a short
// cooldown and a daily cap - the same guard rails a multi-user version needs.
const REWARDED_TEST_UNIT = 'ca-app-pub-3940256099942544/5224354917';
const POINTS_PER_AD = 10;
const DAILY_CAP = 20;
const COOLDOWN_SEC = 30;
const ON_ACCENT = '#0a1503';

// The ad module is native code. In a build made before it was added, loading
// it can fail - catch that so the app still opens and this tab explains why.
let Ads = null;
try {
  Ads = require('react-native-google-mobile-ads');
} catch (e) {
  Ads = null;
}

function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function timeLabel(ts) {
  const d = new Date(ts);
  const today = ymd(new Date());
  const day = ymd(d) === today ? 'Today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return day + ' · ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

const EMPTY = { points: 0, history: [] };

export default function AdsScreen({ adData, setAdData }) {
  const data = { ...EMPTY, ...(adData || {}) };
  const history = data.history || [];
  const todayKey = ymd(new Date());
  const todayCount = history.filter((h) => h.date === todayKey).length;
  const lastTs = history.length ? history[history.length - 1].ts : 0;

  // idle | loading | ready | showing | error | unavailable
  const [phase, setPhase] = useState(Ads ? 'idle' : 'unavailable');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const adRef = useRef(null);
  const earnedRef = useRef(false);
  const alive = useRef(true);

  const cooldownLeft = Math.max(0, COOLDOWN_SEC - Math.floor((now - lastTs) / 1000));
  const capped = todayCount >= DAILY_CAP;

  // tick once a second while cooling down
  useEffect(() => {
    if (cooldownLeft <= 0) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [cooldownLeft]);

  function teardown() {
    if (adRef.current) {
      adRef.current.unsubs.forEach((u) => {
        try {
          u();
        } catch (e) {
          // already removed
        }
      });
      adRef.current = null;
    }
  }

  function credit() {
    const ts = Date.now();
    setAdData((prev) => {
      const d = { ...EMPTY, ...(prev || {}) };
      return {
        points: (d.points || 0) + POINTS_PER_AD,
        history: [...(d.history || []), { id: 'ad' + ts, ts, date: ymd(new Date(ts)), points: POINTS_PER_AD }].slice(-200),
      };
    });
    setNow(ts);
  }

  function loadAd() {
    if (!Ads) {
      setPhase('unavailable');
      return;
    }
    teardown();
    try {
      setError('');
      setPhase('loading');
      earnedRef.current = false;
      const { RewardedAd, RewardedAdEventType, AdEventType } = Ads;
      const ad = RewardedAd.createForAdRequest(REWARDED_TEST_UNIT, { requestNonPersonalizedAdsOnly: true });
      const unsubs = [
        ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          if (alive.current) setPhase('ready');
        }),
        ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
          earnedRef.current = true;
        }),
        ad.addAdEventListener(AdEventType.CLOSED, () => {
          const earned = earnedRef.current;
          teardown();
          if (earned) credit();
          if (alive.current) {
            setPhase('idle');
            setTimeout(() => alive.current && loadAd(), 1200);
          }
        }),
        ad.addAdEventListener(AdEventType.ERROR, (e) => {
          teardown();
          if (alive.current) {
            setError((e && e.message) || 'The ad could not load.');
            setPhase('error');
          }
        }),
      ];
      adRef.current = { ad, unsubs };
      ad.load();
    } catch (e) {
      setError((e && e.message) || 'Ads are not available in this build.');
      setPhase(/native module|not found|undefined/i.test(String(e && e.message)) ? 'unavailable' : 'error');
    }
  }

  // Start the ad engine and preload the first ad when the tab opens.
  useEffect(() => {
    alive.current = true;
    if (!Ads) return undefined;
    (async () => {
      try {
        const mobileAds = Ads.default || Ads.MobileAds;
        await mobileAds().initialize();
        if (alive.current) loadAd();
      } catch (e) {
        if (alive.current) {
          setError((e && e.message) || 'Could not start ads.');
          setPhase('unavailable');
        }
      }
    })();
    return () => {
      alive.current = false;
      teardown();
    };
  }, []);

  function watch() {
    if (phase !== 'ready' || !adRef.current) return;
    try {
      setPhase('showing');
      adRef.current.ad.show();
    } catch (e) {
      setError((e && e.message) || 'Could not show the ad.');
      setPhase('error');
    }
  }

  function resetTest() {
    Alert.alert('Reset test points?', 'Clears your practice points and history. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => setAdData({ ...EMPTY }) },
    ]);
  }

  // ---- the main button ----
  let label = 'Watch an ad  ·  +' + POINTS_PER_AD + ' points';
  let disabled = false;
  let busy = false;
  if (phase === 'unavailable') {
    label = 'Ads need a new app build';
    disabled = true;
  } else if (capped) {
    label = 'Daily limit reached — back tomorrow';
    disabled = true;
  } else if (phase === 'loading' || phase === 'idle') {
    label = 'Getting an ad ready...';
    disabled = true;
    busy = true;
  } else if (phase === 'showing') {
    label = 'Playing...';
    disabled = true;
    busy = true;
  } else if (phase === 'error') {
    label = 'Try again';
  } else if (cooldownLeft > 0) {
    label = 'Next ad in 0:' + String(cooldownLeft).padStart(2, '0');
    disabled = true;
  }

  const recent = [...history].reverse().slice(0, 15);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.testBadge}>
          <MaterialCommunityIcons name="flask-outline" size={16} color={GOLD} />
          <Text style={styles.testBadgeText}>TEST MODE · Google test ads · points are practice, not money</Text>
        </View>

        <View style={styles.hero}>
          <Text style={styles.heroLabel}>YOUR POINTS</Text>
          <Text style={styles.heroValue}>{data.points || 0}</Text>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: Math.min(100, Math.round((todayCount / DAILY_CAP) * 100)) + '%' }]} />
          </View>
          <Text style={styles.heroSub}>
            {todayCount} of {DAILY_CAP} ads today
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.watchBtn, disabled && !busy && styles.watchBtnOff, busy && styles.watchBtnBusy]}
          onPress={phase === 'error' ? loadAd : watch}
          disabled={disabled}
          activeOpacity={0.85}
        >
          {busy ? <ActivityIndicator color={ON_ACCENT} style={{ marginRight: 10 }} /> : (
            <MaterialCommunityIcons name="play-circle" size={24} color={ON_ACCENT} style={{ marginRight: 10 }} />
          )}
          <Text style={styles.watchBtnText}>{label}</Text>
        </TouchableOpacity>

        {phase === 'unavailable' ? (
          <View style={styles.notice}>
            <MaterialCommunityIcons name="alert-circle-outline" size={20} color={ROSE} />
            <Text style={styles.noticeText}>
              The ad module was added after this build of the app was made. Make a new EAS build and install it, and
              this button comes alive.{error ? '\n\n' + error : ''}
            </Text>
          </View>
        ) : null}
        {phase === 'error' ? (
          <View style={styles.notice}>
            <MaterialCommunityIcons name="alert-circle-outline" size={20} color={ROSE} />
            <Text style={styles.noticeText}>{error || 'The ad could not load.'} Check your connection and tap Try again.</Text>
          </View>
        ) : null}

        <View style={styles.statRow}>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>TODAY</Text>
            <Text style={styles.statValue}>{todayCount * POINTS_PER_AD} pts</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>ADS WATCHED</Text>
            <Text style={styles.statValue}>{history.length}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>PER AD</Text>
            <Text style={styles.statValue}>+{POINTS_PER_AD}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>RECENT</Text>
        {recent.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Nothing yet. Watch an ad to your end and the points land here.</Text>
          </View>
        ) : (
          <View style={styles.group}>
            {recent.map((h, i) => (
              <View key={h.id} style={[styles.row, i > 0 && styles.rowDivider]}>
                <View style={styles.rowIcon}>
                  <MaterialCommunityIcons name="play-box-outline" size={20} color={GOLD} />
                </View>
                <Text style={styles.rowText}>Watched an ad</Text>
                <Text style={styles.rowTime}>{timeLabel(h.ts)}</Text>
                <Text style={styles.rowPts}>+{h.points}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.footNote}>
          This is the groundwork for a version other people use. Ads only play when you tap Watch, with a cooldown and a
          daily limit. They are Google's sample ads, so no money is earned.
        </Text>
        {history.length > 0 ? (
          <TouchableOpacity onPress={resetTest} style={styles.resetBtn}>
            <Text style={styles.resetText}>Reset test points</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 120 },
  testBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(151,206,76,0.45)',
    backgroundColor: 'rgba(151,206,76,0.08)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  testBadgeText: { color: GOLD, fontSize: 11, fontWeight: '800', marginLeft: 8, flex: 1, letterSpacing: 0.3 },
  hero: { backgroundColor: CARD, borderRadius: 22, padding: 20, marginBottom: 14, borderWidth: 1, borderColor: BORDER },
  heroLabel: { color: DIM, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  heroValue: { color: GOLD, fontSize: 48, fontWeight: '800', marginTop: 6 },
  bar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginTop: 14 },
  barFill: { height: '100%', borderRadius: 4, backgroundColor: GOLD },
  heroSub: { color: DIM, fontSize: 13, marginTop: 10 },

  watchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GOLD,
    borderRadius: 18,
    paddingVertical: 18,
    marginBottom: 14,
    elevation: 6,
    shadowColor: GOLD,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  watchBtnOff: { backgroundColor: 'rgba(151,206,76,0.35)', elevation: 0 },
  watchBtnBusy: { backgroundColor: 'rgba(151,206,76,0.7)' },
  watchBtnText: { color: ON_ACCENT, fontSize: 16, fontWeight: '800' },

  notice: {
    flexDirection: 'row',
    backgroundColor: 'rgba(234,90,95,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(234,90,95,0.4)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  noticeText: { color: INK, fontSize: 13, lineHeight: 19, marginLeft: 10, flex: 1 },

  statRow: { flexDirection: 'row', marginBottom: 22 },
  stat: { flex: 1, backgroundColor: CARD, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: BORDER, marginRight: 10 },
  statLabel: { color: DIM, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  statValue: { color: INK, fontSize: 17, fontWeight: '800', marginTop: 6 },

  sectionTitle: { color: DIM, fontSize: 12, fontWeight: '800', letterSpacing: 1.5, marginBottom: 10 },
  group: { backgroundColor: CARD, borderRadius: 18, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14 },
  rowDivider: { borderTopWidth: 1, borderTopColor: BORDER },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(151,206,76,0.14)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  rowText: { color: INK, fontSize: 14, fontWeight: '700', flex: 1 },
  rowTime: { color: DIM, fontSize: 11, marginRight: 10 },
  rowPts: { color: GOLD, fontSize: 14, fontWeight: '800' },
  empty: { backgroundColor: CARD, borderRadius: 18, padding: 20, borderWidth: 1, borderColor: BORDER, borderStyle: 'dashed' },
  emptyText: { color: DIM, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  footNote: { color: DIM, fontSize: 11, lineHeight: 16, marginTop: 16, textAlign: 'center', paddingHorizontal: 8 },
  resetBtn: { alignItems: 'center', paddingVertical: 14 },
  resetText: { color: ROSE, fontSize: 12, fontWeight: '700' },
});
