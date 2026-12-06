import React, { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Alert,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { WebView } from 'react-native-webview';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { shared, GOLD, ROSE, INK, DIM, CARD, BORDER, INPUT_BG, JADE_LIGHT } from './theme';

// The Earn tab: open the places you earn from (video, offer and survey sites)
// inside the app, log what you earn, track it toward a payout minimum, and when
// you cash out it can land in your Money flow as money in.
//
// earnData = { sites: [{ id, name, url }], entries: [{ id, type: 'earn' |
// 'cashout', amount, source, note, date, ts }], threshold, uid }

const ON_ACCENT = '#0a1503';
const GREEN = '#4fb894';

function makeId(p) {
  return p + Date.now() + Math.random().toString(36).slice(2, 8);
}
function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function dayTitle(key) {
  const now = new Date();
  const t = ymd(now);
  now.setDate(now.getDate() - 1);
  if (key === t) return 'Today';
  if (key === ymd(now)) return 'Yesterday';
  return new Date(key + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
function money(n) {
  return '$' + (Number(n) || 0).toFixed(2);
}
function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (e) {
    return url;
  }
}

const EMPTY_DATA = { sites: [], entries: [], threshold: 10, uid: '' };

export default function EarnScreen({ earnData, setEarnData, setMoneyLog }) {
  const data = { ...EMPTY_DATA, ...(earnData || {}) };
  const insets = useSafeAreaInsets();
  const todayKey = ymd(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = ymd(yesterdayDate);

  function update(fn) {
    setEarnData((prev) => fn({ ...EMPTY_DATA, ...(prev || {}) }));
  }

  // ---- numbers ----
  const earns = data.entries.filter((e) => e.type === 'earn');
  const cashouts = data.entries.filter((e) => e.type === 'cashout');
  const sum = (list) => list.reduce((n, e) => n + (Number(e.amount) || 0), 0);
  const earned = sum(earns);
  const cashed = sum(cashouts);
  const pending = Math.max(0, earned - cashed);
  const monthPrefix = todayKey.slice(0, 7);
  const todayEarned = sum(earns.filter((e) => e.date === todayKey));
  const monthEarned = sum(earns.filter((e) => (e.date || '').startsWith(monthPrefix)));
  const threshold = Number(data.threshold) || 0;
  const pct = threshold > 0 ? Math.min(100, Math.round((pending / threshold) * 100)) : 0;
  const canCash = threshold > 0 ? pending >= threshold : pending > 0;

  // ---- state ----
  const [browser, setBrowser] = useState(null); // { name, url }
  const [browserLoading, setBrowserLoading] = useState(true);

  const [siteOpen, setSiteOpen] = useState(false);
  const [editingSiteId, setEditingSiteId] = useState(null);
  const [siteDraft, setSiteDraft] = useState({ name: '', url: '' });

  const [entryOpen, setEntryOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [entryDraft, setEntryDraft] = useState({ type: 'earn', amount: '', source: '', note: '', date: todayKey, toMoney: true });
  const [datePick, setDatePick] = useState(false);

  const [thresholdOpen, setThresholdOpen] = useState(false);
  const [thresholdDraft, setThresholdDraft] = useState('');
  const [showAll, setShowAll] = useState(false);

  // ---- sites / browser ----
  function openSite(site) {
    let uid = data.uid;
    if (!uid) {
      uid = 'u' + Math.random().toString(36).slice(2, 10);
      update((d) => ({ ...d, uid }));
    }
    const url = String(site.url).replace(/\{uid\}/g, encodeURIComponent(uid));
    setBrowserLoading(true);
    setBrowser({ name: site.name, url });
  }

  function openSiteAdd() {
    setEditingSiteId(null);
    setSiteDraft({ name: '', url: '' });
    setSiteOpen(true);
  }
  function openSiteEdit(s) {
    setEditingSiteId(s.id);
    setSiteDraft({ name: s.name, url: s.url });
    setSiteOpen(true);
  }
  function saveSite() {
    let url = siteDraft.url.trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(url)) {
      Alert.alert('Link needed', 'Paste the full web address of the page, like https://example.com/watch.');
      return;
    }
    const name = siteDraft.name.trim() || hostOf(url);
    update((d) => ({
      ...d,
      sites: editingSiteId
        ? d.sites.map((s) => (s.id === editingSiteId ? { ...s, name, url } : s))
        : [...d.sites, { id: makeId('site'), name, url }],
    }));
    setSiteOpen(false);
  }
  function deleteSite() {
    Alert.alert('Remove this site?', 'Your logged earnings stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          update((d) => ({ ...d, sites: d.sites.filter((s) => s.id !== editingSiteId) }));
          setSiteOpen(false);
        },
      },
    ]);
  }

  // ---- entries ----
  function openEarnAdd(source) {
    setEditingEntryId(null);
    setEntryDraft({ type: 'earn', amount: '', source: source || '', note: '', date: todayKey, toMoney: true });
    setEntryOpen(true);
  }
  function openCashOut() {
    setEditingEntryId(null);
    setEntryDraft({ type: 'cashout', amount: pending > 0 ? pending.toFixed(2) : '', source: '', note: '', date: todayKey, toMoney: true });
    setEntryOpen(true);
  }
  function openEntryEdit(e) {
    setEditingEntryId(e.id);
    setEntryDraft({ type: e.type, amount: String(e.amount), source: e.source || '', note: e.note || '', date: e.date || todayKey, toMoney: false });
    setEntryOpen(true);
  }
  function saveEntry() {
    const amount = Number(entryDraft.amount) || 0;
    if (amount <= 0) {
      Alert.alert('Amount needed', 'Enter how much it was.');
      return;
    }
    if (entryDraft.type === 'cashout' && !editingEntryId && amount > pending + 0.0001) {
      Alert.alert('More than you have', 'You only have ' + money(pending) + ' waiting to cash out.');
      return;
    }
    const entry = {
      id: editingEntryId || makeId('earn'),
      type: entryDraft.type,
      amount,
      source: entryDraft.source.trim(),
      note: entryDraft.note.trim(),
      date: entryDraft.date,
      ts: Date.now(),
    };
    update((d) => ({
      ...d,
      entries: editingEntryId
        ? d.entries.map((x) => (x.id === editingEntryId ? { ...x, ...entry, ts: x.ts || entry.ts } : x))
        : [...d.entries, entry],
    }));
    // A new cash-out can also show up as money in on the Money screen.
    if (entry.type === 'cashout' && !editingEntryId && entryDraft.toMoney && setMoneyLog) {
      setMoneyLog((prev) => [
        ...(prev || []),
        {
          id: makeId('mv'),
          type: 'in',
          amount,
          note: 'Cash out' + (entry.source ? ': ' + entry.source : ''),
          category: '',
          date: entry.date,
          ts: Date.now(),
        },
      ]);
    }
    setEntryOpen(false);
  }
  function deleteEntry() {
    Alert.alert('Delete this entry?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          update((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== editingEntryId) }));
          setEntryOpen(false);
        },
      },
    ]);
  }

  function saveThreshold() {
    const n = Number(thresholdDraft);
    if (isNaN(n) || n < 0) {
      Alert.alert('Enter an amount', 'Use 0 for no minimum.');
      return;
    }
    update((d) => ({ ...d, threshold: n }));
    setThresholdOpen(false);
  }

  // ---- list ----
  const sorted = [...data.entries].sort(
    (a, b) => (b.date || '').localeCompare(a.date || '') || (b.ts || 0) - (a.ts || 0)
  );
  const shown = showAll ? sorted : sorted.slice(0, 12);

  function renderEntry(e, i) {
    const isEarn = e.type === 'earn';
    return (
      <TouchableOpacity
        key={e.id}
        style={[styles.entryRow, i > 0 && styles.entryDivider]}
        onPress={() => openEntryEdit(e)}
        activeOpacity={0.7}
      >
        <View style={[styles.entryIcon, { backgroundColor: isEarn ? 'rgba(79,184,148,0.16)' : 'rgba(151,206,76,0.16)' }]}>
          <MaterialCommunityIcons name={isEarn ? 'cash-plus' : 'bank-transfer-out'} size={20} color={isEarn ? GREEN : GOLD} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.entryTitle} numberOfLines={1}>
            {isEarn ? e.source || 'Earned' : 'Cashed out' + (e.source ? ' · ' + e.source : '')}
          </Text>
          <Text style={styles.entrySub}>
            {dayTitle(e.date)}
            {e.note ? '  ·  ' + e.note : ''}
          </Text>
        </View>
        <Text style={[styles.entryAmt, { color: isEarn ? GREEN : GOLD }]}>
          {isEarn ? '+' : '-'}
          {money(e.amount)}
        </Text>
      </TouchableOpacity>
    );
  }

  const isDate = (k) => entryDraft.date === k;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Balance */}
        <View style={styles.hero}>
          <Text style={styles.heroLabel}>WAITING TO CASH OUT</Text>
          <Text style={styles.heroValue}>{money(pending)}</Text>
          <View style={styles.heroBar}>
            <View style={[styles.heroBarFill, { width: (threshold > 0 ? pct : pending > 0 ? 100 : 0) + '%' }]} />
          </View>
          <TouchableOpacity
            onPress={() => {
              setThresholdDraft(String(threshold || ''));
              setThresholdOpen(true);
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.heroSub}>
              {threshold > 0
                ? canCash
                  ? 'Payout minimum of ' + money(threshold) + ' reached  ✎'
                  : money(Math.max(0, threshold - pending)) + ' more to reach your ' + money(threshold) + ' payout minimum  ✎'
                : 'No payout minimum set  ✎'}
            </Text>
          </TouchableOpacity>
          <View style={styles.statRow}>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>TODAY</Text>
              <Text style={styles.statValue}>{money(todayEarned)}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>THIS MONTH</Text>
              <Text style={styles.statValue}>{money(monthEarned)}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>ALL TIME</Text>
              <Text style={styles.statValue}>{money(earned)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity style={[styles.actionBtn, styles.actionPrimary]} onPress={() => openEarnAdd('')}>
            <Text style={[styles.actionText, { color: ON_ACCENT }]}>＋ Log earnings</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, !pending && { opacity: 0.4 }]}
            onPress={openCashOut}
            disabled={!pending}
          >
            <Text style={styles.actionText}>💸 Cash out</Text>
          </TouchableOpacity>
        </View>

        {/* Earn now */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>EARN NOW</Text>
          <TouchableOpacity onPress={openSiteAdd} style={styles.addSiteBtn}>
            <Text style={styles.addSiteText}>＋ Add site</Text>
          </TouchableOpacity>
        </View>
        {data.sites.length === 0 ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="web" size={34} color={DIM} />
            <Text style={styles.emptyTitle}>No earning sites yet</Text>
            <Text style={styles.emptyText}>
              Add the page where you watch videos, do offers or take surveys. It opens right here in the app so you
              can earn without leaving, and you log what you make below.
            </Text>
          </View>
        ) : (
          <View style={styles.group}>
            {data.sites.map((s, i) => (
              <View key={s.id} style={[styles.siteRow, i > 0 && styles.entryDivider]}>
                <TouchableOpacity style={styles.siteMain} activeOpacity={0.7} onPress={() => openSite(s)}>
                  <View style={styles.siteIcon}>
                    <MaterialCommunityIcons name="play-circle-outline" size={24} color={GOLD} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.siteName} numberOfLines={1}>{s.name}</Text>
                    <Text style={styles.siteHost} numberOfLines={1}>{hostOf(s.url)}</Text>
                  </View>
                  <Text style={styles.siteOpen}>Open ›</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openSiteEdit(s)} style={styles.siteEdit} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <MaterialCommunityIcons name="pencil-outline" size={18} color={DIM} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
        <Text style={styles.footNote}>
          Use sites that pay you as a user. Don't complete offers or watch ads on a network or ad account you
          run yourself - networks treat that as fraud and close the account.
        </Text>

        {/* Activity */}
        <View style={[styles.sectionHead, { marginTop: 22 }]}>
          <Text style={styles.sectionTitle}>ACTIVITY</Text>
        </View>
        {sorted.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              Nothing logged yet. After you earn, tap ＋ Log earnings so your balance and payout progress stay accurate.
            </Text>
          </View>
        ) : (
          <View style={styles.group}>{shown.map(renderEntry)}</View>
        )}
        {sorted.length > 12 ? (
          <TouchableOpacity style={styles.moreBtn} onPress={() => setShowAll((v) => !v)}>
            <Text style={styles.moreText}>{showAll ? 'Show less' : 'Show all ' + sorted.length}</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      {/* In-app browser */}
      <Modal visible={!!browser} animationType="slide" onRequestClose={() => setBrowser(null)}>
        <View style={[styles.browser, { paddingTop: insets.top }]}>
          <View style={styles.browserBar}>
            <TouchableOpacity onPress={() => setBrowser(null)} style={styles.browserBtn}>
              <MaterialCommunityIcons name="close" size={22} color={INK} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.browserName} numberOfLines={1}>{browser ? browser.name : ''}</Text>
              <Text style={styles.browserHost} numberOfLines={1}>{browser ? hostOf(browser.url) : ''}</Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                const name = browser ? browser.name : '';
                setBrowser(null);
                openEarnAdd(name);
              }}
              style={styles.browserLog}
            >
              <Text style={styles.browserLogText}>＋ Log</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => browser && Linking.openURL(browser.url)} style={styles.browserBtn}>
              <MaterialCommunityIcons name="open-in-new" size={20} color={INK} />
            </TouchableOpacity>
          </View>
          {browser ? (
            <View style={{ flex: 1 }}>
              <WebView
                source={{ uri: browser.url }}
                style={{ flex: 1, backgroundColor: '#fff' }}
                onLoadEnd={() => setBrowserLoading(false)}
                javaScriptEnabled
                domStorageEnabled
                thirdPartyCookiesEnabled
                sharedCookiesEnabled
                allowsInlineMediaPlayback
                allowsFullscreenVideo
                mediaPlaybackRequiresUserAction={false}
                setSupportMultipleWindows={false}
                onShouldStartLoadWithRequest={(req) => {
                  if (/^https?:/i.test(req.url) || req.url === 'about:blank') return true;
                  Linking.openURL(req.url).catch(() => {});
                  return false;
                }}
              />
              {browserLoading ? (
                <View style={styles.browserLoading} pointerEvents="none">
                  <ActivityIndicator color={GOLD} />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Add / edit site */}
      <Modal visible={siteOpen} animationType="slide" transparent onRequestClose={() => setSiteOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.sheetTitle}>{editingSiteId ? 'Edit site' : 'Add an earning site'}</Text>
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={siteDraft.name}
                onChangeText={(v) => setSiteDraft((d) => ({ ...d, name: v }))}
                placeholder="e.g. Video rewards"
                placeholderTextColor="#7c7466"
              />
              <Text style={styles.label}>Web address</Text>
              <TextInput
                style={styles.input}
                value={siteDraft.url}
                onChangeText={(v) => setSiteDraft((d) => ({ ...d, url: v }))}
                placeholder="https://..."
                placeholderTextColor="#7c7466"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              <Text style={styles.hint}>
                If the site wants an id in the link, put {'{uid}'} where it goes and it is replaced with an anonymous
                id for this app.
              </Text>
              <TouchableOpacity style={styles.saveBtn} onPress={saveSite}>
                <Text style={styles.saveBtnText}>{editingSiteId ? 'Save changes' : 'Add site'}</Text>
              </TouchableOpacity>
              {editingSiteId ? (
                <TouchableOpacity style={styles.deleteBtn} onPress={deleteSite}>
                  <Text style={styles.deleteBtnText}>Remove site</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setSiteOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Log earnings / cash out */}
      <Modal visible={entryOpen} animationType="slide" transparent onRequestClose={() => setEntryOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.sheetTitle}>
                {editingEntryId ? 'Edit entry' : entryDraft.type === 'cashout' ? 'Cash out' : 'Log earnings'}
              </Text>

              <TextInput
                style={styles.amountInput}
                value={entryDraft.amount}
                onChangeText={(v) => setEntryDraft((d) => ({ ...d, amount: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#7c7466"
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>{entryDraft.type === 'cashout' ? 'Paid out through' : 'Where did you earn it?'}</Text>
              {entryDraft.type === 'earn' && data.sites.length > 0 ? (
                <View style={styles.chipWrap}>
                  {data.sites.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      style={[styles.chip, entryDraft.source === s.name && styles.chipOn]}
                      onPress={() => setEntryDraft((d) => ({ ...d, source: s.name }))}
                    >
                      <Text style={[styles.chipText, entryDraft.source === s.name && { color: ON_ACCENT }]}>{s.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
              <TextInput
                style={styles.input}
                value={entryDraft.source}
                onChangeText={(v) => setEntryDraft((d) => ({ ...d, source: v }))}
                placeholder={entryDraft.type === 'cashout' ? 'PayPal, gift card, bank...' : 'Site or app name'}
                placeholderTextColor="#7c7466"
              />

              <Text style={styles.label}>Note (optional)</Text>
              <TextInput
                style={styles.input}
                value={entryDraft.note}
                onChangeText={(v) => setEntryDraft((d) => ({ ...d, note: v }))}
                placeholder="20 videos, a survey..."
                placeholderTextColor="#7c7466"
              />

              <Text style={styles.label}>When</Text>
              <View style={styles.chipWrap}>
                <TouchableOpacity style={[styles.chip, isDate(todayKey) && styles.chipOn]} onPress={() => setEntryDraft((d) => ({ ...d, date: todayKey }))}>
                  <Text style={[styles.chipText, isDate(todayKey) && { color: ON_ACCENT }]}>Today</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.chip, isDate(yesterdayKey) && styles.chipOn]} onPress={() => setEntryDraft((d) => ({ ...d, date: yesterdayKey }))}>
                  <Text style={[styles.chipText, isDate(yesterdayKey) && { color: ON_ACCENT }]}>Yesterday</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.chip, !isDate(todayKey) && !isDate(yesterdayKey) && styles.chipOn]}
                  onPress={() => setDatePick(true)}
                >
                  <Text style={[styles.chipText, !isDate(todayKey) && !isDate(yesterdayKey) && { color: ON_ACCENT }]}>
                    📅 {!isDate(todayKey) && !isDate(yesterdayKey) ? dayTitle(entryDraft.date) : 'Pick a date'}
                  </Text>
                </TouchableOpacity>
              </View>

              {entryDraft.type === 'cashout' && !editingEntryId && setMoneyLog ? (
                <TouchableOpacity
                  style={styles.toggleRow}
                  onPress={() => setEntryDraft((d) => ({ ...d, toMoney: !d.toMoney }))}
                  activeOpacity={0.8}
                >
                  <View style={[styles.checkbox, entryDraft.toMoney && styles.checkboxOn]}>
                    {entryDraft.toMoney ? <Text style={{ color: ON_ACCENT, fontSize: 13, fontWeight: '900' }}>✓</Text> : null}
                  </View>
                  <Text style={styles.toggleText}>Also add it to my Money flow as money in</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity style={styles.saveBtn} onPress={saveEntry}>
                <Text style={styles.saveBtnText}>{editingEntryId ? 'Save changes' : 'Save'}</Text>
              </TouchableOpacity>
              {editingEntryId ? (
                <TouchableOpacity style={styles.deleteBtn} onPress={deleteEntry}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEntryOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
        {datePick ? (
          <DateTimePicker
            value={new Date(entryDraft.date + 'T00:00:00')}
            mode="date"
            onChange={(e, d) => {
              setDatePick(false);
              if (e.type !== 'dismissed' && d) setEntryDraft((x) => ({ ...x, date: ymd(d) }));
            }}
          />
        ) : null}
      </Modal>

      {/* Payout minimum */}
      <Modal visible={thresholdOpen} animationType="fade" transparent onRequestClose={() => setThresholdOpen(false)}>
        <View style={styles.centerOverlay}>
          <View style={styles.dialog}>
            <Text style={styles.sheetTitle}>Payout minimum</Text>
            <Text style={styles.hint}>The amount a site needs you to reach before it will pay you out. Use 0 for none.</Text>
            <TextInput
              style={styles.amountInput}
              value={thresholdDraft}
              onChangeText={(v) => setThresholdDraft(v.replace(/[^0-9.]/g, ''))}
              placeholder="10"
              placeholderTextColor="#7c7466"
              keyboardType="decimal-pad"
            />
            <TouchableOpacity style={styles.saveBtn} onPress={saveThreshold}>
              <Text style={styles.saveBtnText}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setThresholdOpen(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 120 },
  hero: {
    backgroundColor: CARD,
    borderRadius: 22,
    padding: 20,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: BORDER,
  },
  heroLabel: { color: DIM, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  heroValue: { color: GOLD, fontSize: 44, fontWeight: '800', marginTop: 6 },
  heroBar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginTop: 14 },
  heroBarFill: { height: '100%', borderRadius: 4, backgroundColor: GOLD },
  heroSub: { color: DIM, fontSize: 13, marginTop: 10, lineHeight: 18 },
  statRow: { flexDirection: 'row', marginTop: 16 },
  stat: { flex: 1 },
  statLabel: { color: DIM, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  statValue: { color: INK, fontSize: 17, fontWeight: '800', marginTop: 4 },

  actionRow: { flexDirection: 'row', marginBottom: 22 },
  actionBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginRight: 10,
  },
  actionPrimary: { backgroundColor: GOLD },
  actionText: { color: GOLD, fontSize: 14, fontWeight: '800' },

  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { color: DIM, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  addSiteBtn: { borderWidth: 1, borderColor: GOLD, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  addSiteText: { color: GOLD, fontSize: 12, fontWeight: '800' },
  group: { backgroundColor: CARD, borderRadius: 18, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  siteRow: { flexDirection: 'row', alignItems: 'center' },
  siteMain: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 14 },
  siteIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(151,206,76,0.14)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  siteName: { color: INK, fontSize: 16, fontWeight: '700' },
  siteHost: { color: DIM, fontSize: 12, marginTop: 2 },
  siteOpen: { color: GOLD, fontSize: 13, fontWeight: '800', marginLeft: 8 },
  siteEdit: { paddingHorizontal: 16, paddingVertical: 14 },
  footNote: { color: DIM, fontSize: 11, lineHeight: 16, marginTop: 10, paddingHorizontal: 4 },

  empty: {
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: BORDER,
    borderStyle: 'dashed',
  },
  emptyTitle: { color: INK, fontSize: 16, fontWeight: '800', marginTop: 8, marginBottom: 6 },
  emptyText: { color: DIM, fontSize: 13, lineHeight: 19, textAlign: 'center' },

  entryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14 },
  entryDivider: { borderTopWidth: 1, borderTopColor: BORDER },
  entryIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  entryTitle: { color: INK, fontSize: 15, fontWeight: '700' },
  entrySub: { color: DIM, fontSize: 12, marginTop: 2 },
  entryAmt: { fontSize: 15, fontWeight: '800', marginLeft: 10 },
  moreBtn: { alignItems: 'center', paddingVertical: 12 },
  moreText: { color: GOLD, fontSize: 13, fontWeight: '800' },

  browser: { flex: 1, backgroundColor: '#070d0b' },
  browserBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 },
  browserBtn: { padding: 10 },
  browserName: { color: INK, fontSize: 15, fontWeight: '800' },
  browserHost: { color: DIM, fontSize: 11, marginTop: 1 },
  browserLog: { backgroundColor: GOLD, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7, marginRight: 4 },
  browserLogText: { color: ON_ACCENT, fontSize: 13, fontWeight: '800' },
  browserLoading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(7,13,11,0.6)' },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  centerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  dialog: { backgroundColor: CARD, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: BORDER },
  sheet: {
    backgroundColor: CARD,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: BORDER,
  },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: INK, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: DIM, marginTop: 16, marginBottom: 6, letterSpacing: 0.5 },
  hint: { color: DIM, fontSize: 12, lineHeight: 17, marginTop: 8 },
  input: {
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: INK,
  },
  amountInput: {
    fontSize: 40,
    fontWeight: '800',
    color: INK,
    textAlign: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  chip: { borderWidth: 1, borderColor: BORDER, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: GOLD, borderColor: GOLD },
  chipText: { color: INK, fontSize: 13, fontWeight: '700' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: GOLD, marginRight: 10, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { backgroundColor: GOLD },
  toggleText: { color: INK, fontSize: 14, flex: 1 },
  saveBtn: { backgroundColor: GOLD, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 22 },
  saveBtnText: { color: ON_ACCENT, fontSize: 16, fontWeight: '800' },
  deleteBtn: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  deleteBtnText: { color: ROSE, fontSize: 14, fontWeight: '700' },
  cancelBtn: { paddingVertical: 10, alignItems: 'center' },
  cancelBtnText: { color: DIM, fontSize: 14 },
});
