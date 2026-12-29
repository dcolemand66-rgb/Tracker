import React, { useState, useRef } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Alert,
  Image,
  Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { shared, GOLD, ROSE, INK, DIM, CARD, BORDER } from './theme';
import MoneyAssets, { assetMonthlyCost } from './MoneyAssets';

function makeId(prefix = 'bill') {
  return prefix + Date.now() + Math.random().toString(36).slice(2, 8);
}

function money(n) {
  const v = Number(n) || 0;
  return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const FREQUENCIES = [
  { id: 'monthly', label: 'Monthly', perMonth: 1 },
  { id: 'weekly', label: 'Weekly', perMonth: 52 / 12 },
  { id: 'fortnightly', label: 'Fortnightly', perMonth: 26 / 12 },
  { id: 'yearly', label: 'Yearly', perMonth: 1 / 12 },
];

// Everything is normalised to a monthly figure so income, bills, and
// goal contributions can actually be compared. A yearly insurance
// premium and a weekly shop are not otherwise comparable numbers.
function monthlyAmount(bill) {
  const f = FREQUENCIES.find((x) => x.id === bill.frequency) || FREQUENCIES[0];
  return (Number(bill.amount) || 0) * f.perMonth;
}

// The Money screen is split into sections so each thing gets its own
// space, instead of one long scroll where everything runs together.
const SECTIONS = [
  { key: 'overview', label: 'Overview', icon: '📊' },
  { key: 'bills', label: 'Bills & Debts', icon: '📄', color: '#ea5a5f' },
  { key: 'goals', label: 'Goals', icon: '🎯', color: '#97ce4c' },
  { key: 'assets', label: 'Cars & Home', icon: '🚗', color: '#6db8f2' },
  { key: 'wishlist', label: 'Wishlist', icon: '🛍️', color: '#a678d4' },
];

// Buylist prices are typed in as free text ("$1,299", "24.99"), so strip
// everything but digits and the decimal point before doing maths on them.
function priceNum(p) {
  const n = parseFloat(String(p == null ? '' : p).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? 0 : n;
}

function Summary({ label, value, sub, color }) {
  return (
    <View style={[styles.summary, color ? { borderLeftColor: color } : null]}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
      {sub ? <Text style={styles.summarySub}>{sub}</Text> : null}
    </View>
  );
}

function SectionCard({ icon, label, value, sub, color, wide, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.sectionCard, wide && styles.sectionCardWide, { borderTopColor: color }]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={styles.sectionCardIcon}>{icon}</Text>
      <Text style={styles.sectionCardLabel}>{label}</Text>
      <Text style={styles.sectionCardValue}>{value}</Text>
      {sub ? <Text style={styles.sectionCardSub}>{sub}</Text> : null}
    </TouchableOpacity>
  );
}

// What you can log under "Spent".
const ENTRY_CATS = [
  { id: 'food', label: 'Food', icon: '🛒' },
  { id: 'eating', label: 'Eating out', icon: '🍔' },
  { id: 'gas', label: 'Gas', icon: '⛽' },
  { id: 'fun', label: 'Fun', icon: '🎮' },
  { id: 'shop', label: 'Shopping', icon: '🛍️' },
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'health', label: 'Health', icon: '💊' },
  { id: 'other', label: 'Other', icon: '📦' },
];

function ymd(d) {
  return (
    d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  );
}

function dayTitle(key) {
  const d = new Date(key + 'T00:00:00');
  const now = new Date();
  const t = ymd(now);
  now.setDate(now.getDate() - 1);
  if (key === t) return 'Today';
  if (key === ymd(now)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function groupByDay(list) {
  const sorted = [...list].sort(
    (a, b) => (b.date || '').localeCompare(a.date || '') || (b.ts || 0) - (a.ts || 0)
  );
  const out = [];
  sorted.forEach((e) => {
    const last = out[out.length - 1];
    if (last && last.date === e.date) last.items.push(e);
    else out.push({ date: e.date, items: [e] });
  });
  return out;
}

function ordinal(d) {
  if (d === 1 || d === 21 || d === 31) return 'st';
  if (d === 2 || d === 22) return 'nd';
  if (d === 3 || d === 23) return 'rd';
  return 'th';
}

export default function SavingsScreen({
  savingsGoals,
  setSavingsGoals,
  bills,
  setBills,
  debts,
  setDebts,
  assets,
  setAssets,
  moneyLog,
  setMoneyLog,
  monthlyIncome,
  setMonthlyIncome,
  groceries,
  buylist,
  buylistCategories,
  trips,
  onOpenBuylist,
}) {
  const [section, setSection] = useState('overview');
  const scrollRef = useRef(null);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBillId, setEditingBillId] = useState(null);
  const [billDraft, setBillDraft] = useState({ name: '', amount: '', frequency: 'monthly', dueDay: '' });
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [incomeDraft, setIncomeDraft] = useState('');
  const [entryOpen, setEntryOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [entryDraft, setEntryDraft] = useState({ type: 'out', amount: '', note: '', category: 'food', date: '' });
  const [entryDatePick, setEntryDatePick] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState(null);
  const [goalDraft, setGoalDraft] = useState({ name: '', target: '', saved: '', monthly: '' });

  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebtId, setEditingDebtId] = useState(null);
  const [debtDraft, setDebtDraft] = useState({ name: '', balance: '', apr: '', minPayment: '' });

  const billsList = bills || [];
  const goals = savingsGoals || [];
  const debtsList = debts || [];

  const income = Number(monthlyIncome) || 0;
  const billsTotal = billsList.reduce((n, b) => n + monthlyAmount(b), 0);
  const goalsTotal = goals.reduce((n, g) => n + (Number(g.monthly) || 0), 0);
  const debtsTotal = debtsList.reduce((n, d) => n + (Number(d.minPayment) || 0), 0);
  // Vehicles/home only count here when switched on, since their payment is
  // often already listed as a bill or debt and would otherwise be doubled.
  const assetsTotal = (assets || [])
    .filter((a) => a.inBudget)
    .reduce((n, a) => n + assetMonthlyCost(a), 0);
  const free = income - billsTotal - goalsTotal - debtsTotal - assetsTotal;

  // Money flow for this month: what comes in (income + anything extra you log),
  // what goes out (the planned bills, debt payments and goals + what you log as
  // spent), and what's left.
  const todayKey = ymd(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = ymd(yesterdayDate);
  const monthPrefix = todayKey.slice(0, 7);
  const log = moneyLog || [];
  const monthEntries = log.filter((e) => (e.date || '').startsWith(monthPrefix));
  const earlierEntries = log.filter((e) => !(e.date || '').startsWith(monthPrefix));
  const extraIn = monthEntries.filter((e) => e.type === 'in').reduce((n, e) => n + (Number(e.amount) || 0), 0);
  const spentTotal = monthEntries.filter((e) => e.type === 'out').reduce((n, e) => n + (Number(e.amount) || 0), 0);
  const inTotal = income + extraIn;
  const outTotal = billsTotal + debtsTotal + goalsTotal + assetsTotal + spentTotal;
  const left = inTotal - outTotal;
  const thisMonthDays = groupByDay(monthEntries);
  const earlierDays = groupByDay(earlierEntries);
  const outRows = [
    { label: 'Bills', icon: '📄', amount: billsTotal, color: '#e0a94b', go: 'bills' },
    { label: 'Debt payments', icon: '💳', amount: debtsTotal, color: '#c96a3e', go: 'bills' },
    { label: 'Goals', icon: '🎯', amount: goalsTotal, color: GOLD, go: 'goals' },
    ...(assetsTotal > 0 ? [{ label: 'Cars & home', icon: '🚗', amount: assetsTotal, color: '#6db8f2', go: 'assets' }] : []),
    { label: 'Spending', icon: '🧾', amount: spentTotal, color: ROSE, go: null },
  ];

  // Real spending this month, pulled directly from what's already
  // tracked in Groceries/Buylist/Travel - not a separate manually-kept
  // total that could drift out of sync with the real data.
  function isThisMonth(dateValue) {
    if (!dateValue) return false;
    const d = new Date(dateValue);
    if (isNaN(d.getTime())) return false;
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  const groceriesSpend = (groceries || []).reduce((sum, g) => {
    const thisMonthEntries = (g.priceHistory || []).filter((h) => isThisMonth(h.date));
    return sum + thisMonthEntries.reduce((s, h) => s + (Number(h.price) || 0), 0);
  }, 0);
  const buylistSpend = (buylist || []).reduce((sum, b) => {
    if (!isThisMonth(b.addedAt)) return sum;
    return sum + (parseFloat(b.price) || 0);
  }, 0);
  const travelSpend = (trips || []).reduce((sum, t) => {
    const items = t.items || [];
    return (
      sum +
      items.reduce((s, i) => {
        const thisMonthEntries = (i.priceHistory || []).filter((h) => isThisMonth(h.date));
        return s + thisMonthEntries.reduce((s2, h) => s2 + (Number(h.price) || 0), 0);
      }, 0)
    );
  }, 0);
  const spendingBreakdown = [
    { label: 'Bills', amount: billsTotal, color: '#e0a94b', icon: '📄' },
    { label: 'Debt payments', amount: debtsTotal, color: ROSE, icon: '💳' },
    { label: 'Groceries', amount: groceriesSpend, color: '#4fb894', icon: '🛒' },
    { label: 'Buylist', amount: buylistSpend, color: '#6db8f2', icon: '🛍️' },
    { label: 'Travel', amount: travelSpend, color: '#a678d4', icon: '✈️' },
  ];
  const spendingMax = Math.max(1, ...spendingBreakdown.map((s) => s.amount));

  function openDebtAdd() {
    setEditingDebtId(null);
    setDebtDraft({ name: '', balance: '', apr: '', minPayment: '' });
    setDebtModalOpen(true);
  }
  function openDebtEdit(d) {
    setEditingDebtId(d.id);
    setDebtDraft({
      name: d.name,
      balance: String(d.balance || ''),
      apr: String(d.apr || ''),
      minPayment: String(d.minPayment || ''),
    });
    setDebtModalOpen(true);
  }
  function saveDebt() {
    const name = debtDraft.name.trim();
    if (!name) {
      Alert.alert('Name required', 'What is this debt for?');
      return;
    }
    const d = {
      id: editingDebtId || makeId('debt'),
      name,
      balance: Number(debtDraft.balance) || 0,
      apr: Number(debtDraft.apr) || 0,
      minPayment: Number(debtDraft.minPayment) || 0,
    };
    if (editingDebtId) {
      setDebts((prev) => prev.map((x) => (x.id === editingDebtId ? d : x)));
    } else {
      setDebts((prev) => [...prev, d]);
    }
    setDebtModalOpen(false);
  }
  function deleteDebt(id) {
    Alert.alert('Delete debt?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => setDebts((prev) => prev.filter((x) => x.id !== id)) },
    ]);
  }

  function openBillAdd() {
    setEditingBillId(null);
    setBillDraft({ name: '', amount: '', frequency: 'monthly', dueDay: '' });
    setBillModalOpen(true);
  }
  function openBillEdit(b) {
    setEditingBillId(b.id);
    setBillDraft({
      name: b.name,
      amount: String(b.amount || ''),
      frequency: b.frequency || 'monthly',
      dueDay: String(b.dueDay || ''),
    });
    setBillModalOpen(true);
  }
  function saveBill() {
    const name = billDraft.name.trim();
    if (!name) {
      Alert.alert('Name required', 'What is this bill for?');
      return;
    }
    const entry = {
      id: editingBillId || makeId(),
      name,
      amount: Number(billDraft.amount) || 0,
      frequency: billDraft.frequency,
      dueDay: Number(billDraft.dueDay) || 0,
    };
    setBills((prev) =>
      editingBillId
        ? (prev || []).map((b) => (b.id === editingBillId ? entry : b))
        : [...(prev || []), entry]
    );
    setBillModalOpen(false);
  }
  function deleteBill() {
    setBills((prev) => (prev || []).filter((b) => b.id !== editingBillId));
    setBillModalOpen(false);
  }

  function openGoalAdd() {
    setEditingGoalId(null);
    setGoalDraft({ name: '', target: '', saved: '', monthly: '' });
    setGoalModalOpen(true);
  }
  function openGoalEdit(g) {
    setEditingGoalId(g.id);
    setGoalDraft({
      name: g.name,
      target: String(g.target || ''),
      saved: String(g.saved || ''),
      monthly: String(g.monthly || ''),
    });
    setGoalModalOpen(true);
  }
  function saveGoal() {
    const name = goalDraft.name.trim();
    if (!name) {
      Alert.alert('Name required', 'What are you saving for?');
      return;
    }
    const entry = {
      id: editingGoalId || makeId('goal'),
      name,
      target: Number(goalDraft.target) || 0,
      saved: Number(goalDraft.saved) || 0,
      monthly: Number(goalDraft.monthly) || 0,
    };
    setSavingsGoals((prev) =>
      editingGoalId
        ? (prev || []).map((g) => (g.id === editingGoalId ? entry : g))
        : [...(prev || []), entry]
    );
    setGoalModalOpen(false);
  }
  function deleteGoal() {
    setSavingsGoals((prev) => (prev || []).filter((g) => g.id !== editingGoalId));
    setGoalModalOpen(false);
  }

  const sortedBills = [...billsList].sort((a, b) => monthlyAmount(b) - monthlyAmount(a));

  // ---- money flow: what came in, what went out, what's left ----------------
  function openIncome() {
    setIncomeDraft(String(income || ''));
    setIncomeOpen(true);
  }

  function openEntryAdd(type) {
    setEditingEntryId(null);
    setEntryDraft({ type, amount: '', note: '', category: 'food', date: todayKey });
    setEntryOpen(true);
  }
  function openEntryEdit(e) {
    setEditingEntryId(e.id);
    setEntryDraft({
      type: e.type,
      amount: String(e.amount),
      note: e.note || '',
      category: e.category || 'food',
      date: e.date || todayKey,
    });
    setEntryOpen(true);
  }
  function saveEntry() {
    const amount = Number(entryDraft.amount) || 0;
    if (amount <= 0) {
      Alert.alert('Amount needed', 'Enter how much it was.');
      return;
    }
    const entry = {
      id: editingEntryId || makeId('mv'),
      type: entryDraft.type,
      amount,
      note: entryDraft.note.trim(),
      category: entryDraft.type === 'out' ? entryDraft.category : '',
      date: entryDraft.date,
      ts: Date.now(),
    };
    setMoneyLog((prev) =>
      editingEntryId
        ? (prev || []).map((x) => (x.id === editingEntryId ? { ...x, ...entry, ts: x.ts || entry.ts } : x))
        : [...(prev || []), entry]
    );
    setEntryOpen(false);
  }
  function deleteEntry() {
    Alert.alert('Delete this entry?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setMoneyLog((prev) => (prev || []).filter((x) => x.id !== editingEntryId));
          setEntryOpen(false);
        },
      },
    ]);
  }

  function renderDay(day) {
    const net = day.items.reduce((n, e) => n + (e.type === 'in' ? e.amount : -e.amount), 0);
    return (
      <View key={day.date} style={styles.dayBlock}>
        <View style={styles.dayHead}>
          <Text style={styles.dayLabel}>{dayTitle(day.date)}</Text>
          <Text style={styles.dayNet}>
            {net < 0 ? '-' : '+'}
            {money(Math.abs(net))}
          </Text>
        </View>
        <View style={styles.dayCard}>
          {day.items.map((e, i) => {
            const cat = ENTRY_CATS.find((c) => c.id === e.category);
            const isIn = e.type === 'in';
            return (
              <TouchableOpacity
                key={e.id}
                style={[styles.entryRow, i > 0 && styles.entryDivider]}
                onPress={() => openEntryEdit(e)}
                activeOpacity={0.7}
              >
                <Text style={styles.entryIcon}>{isIn ? '💵' : cat ? cat.icon : '🧾'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.entryNote} numberOfLines={1}>
                    {e.note || (isIn ? 'Money in' : cat ? cat.label : 'Spent')}
                  </Text>
                  {e.note && !isIn && cat ? <Text style={styles.entryCat}>{cat.label}</Text> : null}
                </View>
                <Text style={[styles.entryAmt, { color: isIn ? '#4fb894' : ROSE }]}>
                  {isIn ? '+' : '-'}
                  {money(e.amount)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  }

  function goTo(key) {
    setSection(key);
    if (scrollRef.current) scrollRef.current.scrollTo({ y: 0, animated: false });
  }

  const totalDebtBalance = debtsList.reduce((n, d) => n + (Number(d.balance) || 0), 0);
  const goalsSaved = goals.reduce((n, g) => n + (Number(g.saved) || 0), 0);
  const goalsTarget = goals.reduce((n, g) => n + (Number(g.target) || 0), 0);
  const assetList = assets || [];
  const assetsEquity = assetList.reduce(
    (n, a) => n + ((Number(a.value) || 0) - (Number(a.balance) || 0)),
    0
  );
  const assetsOwed = assetList.reduce((n, a) => n + (Number(a.balance) || 0), 0);
  const assetsMonthlyAll = assetList.reduce((n, a) => n + assetMonthlyCost(a), 0);

  // Wishlist = the Buylist tab. Prices are read from there, grouped by
  // its categories, so there is nothing to keep in sync by hand.
  const wishItems = buylist || [];
  const wishTotal = wishItems.reduce((n, it) => n + priceNum(it.price), 0);
  const wishUnpriced = wishItems.filter((it) => priceNum(it.price) <= 0).length;
  const wishGroups = [
    ...(buylistCategories || []).map((c) => ({ key: c.id, name: c.name, color: c.color, items: [] })),
    { key: 'none', name: 'No category', color: DIM, items: [] },
  ];
  wishItems.forEach((it) => {
    const g = wishGroups.find((x) => x.key === it.categoryId) || wishGroups[wishGroups.length - 1];
    g.items.push(it);
  });
  const shownWishGroups = wishGroups
    .filter((g) => g.items.length > 0)
    .map((g) => ({
      ...g,
      items: [...g.items].sort((a, b) => priceNum(b.price) - priceNum(a.price)),
      total: g.items.reduce((n, it) => n + priceNum(it.price), 0),
    }));
  const wishMonths = left > 0 && wishTotal > 0 ? Math.ceil(wishTotal / left) : null;

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Text style={shared.h1}>Money</Text>
        <Text style={shared.tagline}>What comes in, what goes out, what's left</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.pillScroll}
        contentContainerStyle={styles.pillBar}
      >
        {SECTIONS.map((sec) => {
          const active = section === sec.key;
          return (
            <TouchableOpacity
              key={sec.key}
              style={[styles.pill, active && styles.pillActive]}
              onPress={() => goTo(sec.key)}
              activeOpacity={0.8}
            >
              <Text style={styles.pillIcon}>{sec.icon}</Text>
              <Text style={[styles.pillText, active && styles.pillTextActive]}>{sec.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.sectionBody}>
        {section === 'overview' && (
          <>
            <View style={styles.flowHero}>
              <Text style={styles.flowLabel}>LEFT THIS MONTH</Text>
              <Text style={[styles.flowValue, left < 0 && { color: ROSE }]}>
                {left < 0 ? '-' : ''}
                {money(Math.abs(left))}
              </Text>
              {inTotal > 0 ? (
                <>
                  <View style={styles.flowBar}>
                    <View
                      style={[
                        styles.flowBarFill,
                        {
                          width: Math.min(100, Math.round((outTotal / inTotal) * 100)) + '%',
                          backgroundColor: left < 0 ? ROSE : GOLD,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.flowSub}>
                    {left < 0
                      ? money(Math.abs(left)) + ' more going out than coming in'
                      : Math.round((outTotal / inTotal) * 100) + '% of what comes in is spoken for'}
                  </Text>
                </>
              ) : (
                <Text style={styles.flowSub}>Tap "Money in" below to set your monthly income.</Text>
              )}
            </View>

            <View style={styles.flowRow}>
              <TouchableOpacity
                style={[styles.flowChip, { borderColor: 'rgba(79,184,148,0.45)' }]}
                onPress={openIncome}
                activeOpacity={0.8}
              >
                <Text style={styles.flowChipLabel}>↓ MONEY IN</Text>
                <Text style={[styles.flowChipValue, { color: '#4fb894' }]}>{money(inTotal)}</Text>
                <Text style={styles.flowChipSub}>
                  {income > 0 ? 'Income ' + money(income) : 'Tap to set income'}
                  {extraIn > 0 ? ' + ' + money(extraIn) + ' extra' : ''}
                </Text>
              </TouchableOpacity>
              <View style={[styles.flowChip, { borderColor: 'rgba(234,90,95,0.45)' }]}>
                <Text style={styles.flowChipLabel}>↑ MONEY OUT</Text>
                <Text style={[styles.flowChipValue, { color: ROSE }]}>{money(outTotal)}</Text>
                <Text style={styles.flowChipSub}>Bills, goals, spending</Text>
              </View>
            </View>

            <Text style={styles.groupLabel}>WHERE IT GOES</Text>
            <View style={styles.outCard}>
              {outRows.map((r, i) => (
                <TouchableOpacity
                  key={r.label}
                  style={[styles.outRow, i > 0 && styles.outRowDivider]}
                  activeOpacity={r.go ? 0.7 : 1}
                  onPress={r.go ? () => goTo(r.go) : undefined}
                >
                  <Text style={styles.outIcon}>{r.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <View style={styles.outTop}>
                      <Text style={styles.outLabel}>{r.label}</Text>
                      <Text style={styles.outAmt}>{money(r.amount)}</Text>
                    </View>
                    <View style={styles.outBar}>
                      <View
                        style={[
                          styles.outBarFill,
                          { width: (outTotal > 0 ? Math.round((r.amount / outTotal) * 100) : 0) + '%', backgroundColor: r.color },
                        ]}
                      />
                    </View>
                  </View>
                  {r.go ? <Text style={styles.outArrow}>›</Text> : <View style={{ width: 14 }} />}
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.activityHead}>
              <Text style={[styles.groupLabel, { marginBottom: 0 }]}>ACTIVITY</Text>
              <TouchableOpacity style={styles.addEntryBtn} onPress={() => openEntryAdd('out')}>
                <Text style={styles.addEntryText}>＋ Add</Text>
              </TouchableOpacity>
            </View>
            {thisMonthDays.length === 0 ? (
              <View style={styles.emptyActivity}>
                <Text style={styles.emptyActivityText}>
                  Nothing logged yet this month. Tap ＋ Add when you spend money or get paid and it shows up here.
                </Text>
              </View>
            ) : (
              thisMonthDays.map(renderDay)
            )}
            {earlierEntries.length > 0 ? (
              <TouchableOpacity style={styles.earlierBtn} onPress={() => setShowEarlier((v) => !v)}>
                <Text style={styles.earlierText}>
                  {showEarlier ? 'Hide earlier months' : 'Show earlier months (' + earlierEntries.length + ')'}
                </Text>
              </TouchableOpacity>
            ) : null}
            {showEarlier ? earlierDays.map(renderDay) : null}
          </>
        )}

        {section === 'bills' && (
          <>
            <Summary
              label="BILLS & DEBT EACH MONTH" color="#ea5a5f"
              value={money(billsTotal + debtsTotal)}
              sub={
                billsList.length + (billsList.length === 1 ? ' bill' : ' bills') +
                ' · ' + debtsList.length + (debtsList.length === 1 ? ' debt' : ' debts') +
                (totalDebtBalance > 0 ? ' · ' + money(totalDebtBalance) + ' owed' : '')
              }
            />
        <View style={shared.block}>
          <View style={shared.blockHead}>
            <Text style={shared.blockTitle}>📄 Bills</Text>
            <TouchableOpacity onPress={openBillAdd}>
              <Text style={styles.addLink}>+ Add</Text>
            </TouchableOpacity>
          </View>
          {sortedBills.length === 0 ? (
            <Text style={shared.tagline}>
              Add your recurring costs to see what they really take each month.
            </Text>
          ) : (
            sortedBills.map((b) => {
              const freq = FREQUENCIES.find((f) => f.id === b.frequency) || FREQUENCIES[0];
              return (
                <TouchableOpacity key={b.id} style={shared.row} onPress={() => openBillEdit(b)}>
                  <View style={{ flex: 1 }}>
                    <Text style={shared.rowName}>{b.name}</Text>
                    <Text style={styles.billMeta}>
                      {money(b.amount)} {freq.label.toLowerCase()}
                      {b.dueDay ? ` - due ${b.dueDay}${ordinal(b.dueDay)}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.billMonthly}>{money(monthlyAmount(b))}/mo</Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        <View style={shared.block}>
          <View style={shared.blockHead}>
            <Text style={shared.blockTitle}>💳 Debts</Text>
            <TouchableOpacity onPress={openDebtAdd}>
              <Text style={styles.addLink}>+ Add</Text>
            </TouchableOpacity>
          </View>
          {debtsList.length === 0 ? (
            <Text style={shared.tagline}>No debts tracked - nice, or add one to keep an eye on it.</Text>
          ) : (
            debtsList.map((d) => (
              <TouchableOpacity key={d.id} style={shared.row} onPress={() => openDebtEdit(d)}>
                <View style={{ flex: 1 }}>
                  <Text style={shared.rowName}>{d.name}</Text>
                  <Text style={styles.billMeta}>
                    {money(d.balance)} balance{d.apr > 0 ? ` - ${d.apr}% APR` : ''}
                  </Text>
                </View>
                <Text style={styles.billMonthly}>{money(d.minPayment)}/mo</Text>
              </TouchableOpacity>
            ))
          )}
        </View>

          </>
        )}

        {section === 'goals' && (
          <>
            <Summary
              label="SAVED SO FAR" color="#97ce4c"
              value={money(goalsSaved)}
              sub={goals.length
                ? 'of ' + money(goalsTarget) + ' across ' + goals.length + (goals.length === 1 ? ' goal' : ' goals')
                : 'no goals yet'}
            />
        <View style={shared.block}>
          <View style={shared.blockHead}>
            <Text style={shared.blockTitle}>🎯 Goals</Text>
            <TouchableOpacity onPress={openGoalAdd}>
              <Text style={styles.addLink}>+ Add</Text>
            </TouchableOpacity>
          </View>
          {goals.length === 0 ? (
            <View style={styles.goalsEmpty}>
              <Text style={styles.goalsEmptyIcon}>🎯</Text>
              <Text style={styles.goalsEmptyTitle}>Nothing you're saving toward yet</Text>
              <Text style={styles.goalsEmptyBody}>
                Add a goal - a trip, an emergency fund, a big purchase - set a
                monthly amount, and this screen tracks the countdown for you.
              </Text>
              <TouchableOpacity style={styles.goalsEmptyBtn} onPress={openGoalAdd}>
                <Text style={styles.goalsEmptyBtnText}>+ Add a Goal</Text>
              </TouchableOpacity>
            </View>
          ) : (
            goals.map((g) => {
              const pct = g.target ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
              const remaining = Math.max(0, (g.target || 0) - (g.saved || 0));
              const months = g.monthly > 0 ? Math.ceil(remaining / g.monthly) : null;
              return (
                <TouchableOpacity key={g.id} style={styles.goalRow} onPress={() => openGoalEdit(g)}>
                  <View style={styles.goalHead}>
                    <Text style={shared.rowName}>{g.name}</Text>
                    <Text style={styles.goalPct}>{pct}%</Text>
                  </View>
                  <View style={styles.goalBarTrack}>
                    <View style={[styles.goalBarFill, { width: `${pct}%` }]} />
                  </View>
                  <Text style={styles.goalMeta}>
                    {money(g.saved)} of {money(g.target)}
                    {g.monthly > 0 ? ` - ${money(g.monthly)}/mo` : ' - no monthly amount set'}
                    {months !== null && remaining > 0
                      ? ` - ${months} month${months === 1 ? '' : 's'} to go`
                      : ''}
                    {remaining === 0 && g.target > 0 ? ' - reached' : ''}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>
          </>
        )}

        {section === 'assets' && (
          <>
            <Summary
              label="EQUITY IN CARS & HOME" color="#6db8f2"
              value={money(assetsEquity)}
              sub={assetList.length
                ? money(assetsOwed) + ' still owed - ' + money(assetsMonthlyAll) + '/mo to keep them'
                : 'add a vehicle or your home to start tracking'}
            />
            <MoneyAssets assets={assets} setAssets={setAssets} />
          </>
        )}

        {section === 'wishlist' && (
          <>
            <Summary
              label="WISHLIST TOTAL" color="#a678d4"
              value={money(wishTotal)}
              sub={
                wishItems.length
                  ? wishItems.length + (wishItems.length === 1 ? ' item' : ' items') +
                    (wishUnpriced ? ' - ' + wishUnpriced + ' without a price' : '') +
                    (wishMonths ? ' - about ' + wishMonths + (wishMonths === 1 ? ' month' : ' months') +
                      ' of your free money' : '')
                  : 'nothing on it yet'
              }
            />
            {wishItems.length === 0 ? (
              <View style={shared.block}>
                <Text style={styles.wishEmpty}>
                  Items you add in the Buylist tab show up here with their prices, so you can see
                  what your wishlist adds up to.
                </Text>
              </View>
            ) : (
              shownWishGroups.map((g) => (
                <View key={g.key} style={shared.block}>
                  <TouchableOpacity
                    style={styles.wishGroupHead}
                    activeOpacity={onOpenBuylist ? 0.7 : 1}
                    onPress={() => onOpenBuylist && onOpenBuylist(g.key === 'none' ? 'all' : g.key)}
                  >
                    <View style={[styles.wishDot, { backgroundColor: g.color || DIM }]} />
                    <Text style={styles.wishGroupName}>{g.name}</Text>
                    <Text style={styles.wishGroupTotal}>{money(g.total)}</Text>
                    {onOpenBuylist ? <Text style={styles.wishChevron}>›</Text> : null}
                  </TouchableOpacity>
                  {g.items.map((it) => {
                    const price = priceNum(it.price);
                    const months = free > 0 && price > 0 ? Math.ceil(price / free) : null;
                    return (
                      <TouchableOpacity
                        key={it.id}
                        style={styles.wishRow}
                        activeOpacity={onOpenBuylist ? 0.7 : 1}
                        onPress={() => onOpenBuylist && onOpenBuylist(it.categoryId || 'all')}
                      >
                        {it.image ? (
                          <Image source={{ uri: it.image }} style={styles.wishImg} />
                        ) : (
                          <View style={[styles.wishImg, styles.wishImgPlaceholder]}>
                            <Text style={styles.wishImgLetter}>
                              {(it.title || '?').charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={styles.wishTitle} numberOfLines={2}>{it.title}</Text>
                          {months ? (
                            <Text style={styles.wishMeta}>
                              {months === 1 ? 'Within one month of free money' : 'About ' + months + ' months of free money'}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={[styles.wishPrice, price <= 0 && styles.wishPriceNone]}>
                          {price > 0 ? money(price) : 'No price'}
                        </Text>
                        {it.url ? (
                          <TouchableOpacity
                            onPress={() => Linking.openURL(it.url)}
                            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                            style={styles.wishLinkBtn}
                          >
                            <Text style={styles.wishLinkText}>🔗</Text>
                          </TouchableOpacity>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))
            )}
            {onOpenBuylist ? (
              <TouchableOpacity style={styles.wishOpenBtn} onPress={() => onOpenBuylist('all')}>
                <Text style={styles.wishOpenText}>🛍️  Open Buylist</Text>
              </TouchableOpacity>
            ) : null}
            {wishItems.length > 0 ? (
              <Text style={styles.wishHint}>
                Tap an item or category to open it in the Buylist. 🔗 opens the product page.
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>

      <Modal visible={entryOpen} animationType="slide" transparent onRequestClose={() => setEntryOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.sheetTitle}>{editingEntryId ? 'Edit entry' : 'Add to your money flow'}</Text>

              <View style={styles.typeRow}>
                <TouchableOpacity
                  style={[styles.typeBtn, entryDraft.type === 'out' && styles.typeBtnOut]}
                  onPress={() => setEntryDraft((d) => ({ ...d, type: 'out' }))}
                >
                  <Text style={[styles.typeBtnText, entryDraft.type === 'out' && { color: '#fff' }]}>↑ Spent</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.typeBtn, entryDraft.type === 'in' && styles.typeBtnIn]}
                  onPress={() => setEntryDraft((d) => ({ ...d, type: 'in' }))}
                >
                  <Text style={[styles.typeBtnText, entryDraft.type === 'in' && { color: '#fff' }]}>↓ Money in</Text>
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.amountInput}
                value={entryDraft.amount}
                onChangeText={(v) => setEntryDraft((d) => ({ ...d, amount: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#7c7466"
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>{entryDraft.type === 'out' ? 'What was it for?' : 'Where did it come from?'}</Text>
              <TextInput
                style={styles.input}
                value={entryDraft.note}
                onChangeText={(v) => setEntryDraft((d) => ({ ...d, note: v }))}
                placeholder={entryDraft.type === 'out' ? 'Groceries, gas, dinner...' : 'Paycheck, refund, gift...'}
                placeholderTextColor="#9aa5b1"
              />

              {entryDraft.type === 'out' ? (
                <>
                  <Text style={styles.label}>Category</Text>
                  <View style={styles.catWrap}>
                    {ENTRY_CATS.map((c) => (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.catChip, entryDraft.category === c.id && styles.catChipOn]}
                        onPress={() => setEntryDraft((d) => ({ ...d, category: c.id }))}
                      >
                        <Text style={[styles.catChipText, entryDraft.category === c.id && { color: '#0a1503' }]}>
                          {c.icon} {c.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : null}

              <Text style={styles.label}>When</Text>
              <View style={styles.catWrap}>
                <TouchableOpacity
                  style={[styles.catChip, entryDraft.date === todayKey && styles.catChipOn]}
                  onPress={() => setEntryDraft((d) => ({ ...d, date: todayKey }))}
                >
                  <Text style={[styles.catChipText, entryDraft.date === todayKey && { color: '#0a1503' }]}>Today</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.catChip, entryDraft.date === yesterdayKey && styles.catChipOn]}
                  onPress={() => setEntryDraft((d) => ({ ...d, date: yesterdayKey }))}
                >
                  <Text style={[styles.catChipText, entryDraft.date === yesterdayKey && { color: '#0a1503' }]}>Yesterday</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.catChip, entryDraft.date !== todayKey && entryDraft.date !== yesterdayKey && styles.catChipOn]}
                  onPress={() => setEntryDatePick(true)}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      entryDraft.date !== todayKey && entryDraft.date !== yesterdayKey && { color: '#0a1503' },
                    ]}
                  >
                    📅 {entryDraft.date !== todayKey && entryDraft.date !== yesterdayKey ? dayTitle(entryDraft.date) : 'Pick a date'}
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.saveBtn} onPress={saveEntry}>
                <Text style={styles.saveBtnText}>{editingEntryId ? 'Save changes' : 'Add'}</Text>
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
        {entryDatePick ? (
          <DateTimePicker
            value={new Date(entryDraft.date + 'T00:00:00')}
            mode="date"
            onChange={(e, d) => {
              setEntryDatePick(false);
              if (e.type !== 'dismissed' && d) setEntryDraft((x) => ({ ...x, date: ymd(d) }));
            }}
          />
        ) : null}
      </Modal>

      <Modal visible={incomeOpen} animationType="slide" transparent onRequestClose={() => setIncomeOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Monthly income</Text>
            <Text style={styles.label}>What comes in each month, after tax</Text>
            <TextInput
              style={styles.input}
              value={incomeDraft}
              onChangeText={(v) => setIncomeDraft(v.replace(/[^0-9.]/g, ''))}
              placeholder="0.00"
              placeholderTextColor="#9aa5b1"
              keyboardType="decimal-pad"
            />
            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => {
                setMonthlyIncome(Number(incomeDraft) || 0);
                setIncomeOpen(false);
              }}
            >
              <Text style={styles.saveBtnText}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setIncomeOpen(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={billModalOpen} animationType="slide" transparent onRequestClose={() => setBillModalOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>{editingBillId ? 'Edit Bill' : 'Add Bill'}</Text>

              <Text style={styles.label}>What is it?</Text>
              <TextInput
                style={styles.input}
                value={billDraft.name}
                onChangeText={(v) => setBillDraft((d) => ({ ...d, name: v }))}
                placeholder="Rent, phone, insurance..."
                placeholderTextColor="#9aa5b1"
              />

              <Text style={styles.label}>Amount</Text>
              <TextInput
                style={styles.input}
                value={billDraft.amount}
                onChangeText={(v) => setBillDraft((d) => ({ ...d, amount: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>How often</Text>
              <View style={styles.freqRow}>
                {FREQUENCIES.map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    style={[styles.freqChip, billDraft.frequency === f.id && styles.freqChipSel]}
                    onPress={() => setBillDraft((d) => ({ ...d, frequency: f.id }))}
                  >
                    <Text
                      style={[
                        styles.freqChipText,
                        billDraft.frequency === f.id && styles.freqChipTextSel,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Day of month it's due</Text>
              <View style={styles.dayGrid}>
                {Array.from({ length: 31 }).map((_, i) => {
                  const day = i + 1;
                  const sel = Number(billDraft.dueDay) === day;
                  return (
                    <TouchableOpacity
                      key={day}
                      style={[styles.dayCell, sel && styles.dayCellSel]}
                      onPress={() =>
                        setBillDraft((d) => ({ ...d, dueDay: sel ? '' : String(day) }))
                      }
                    >
                      <Text style={[styles.dayCellText, sel && styles.dayCellTextSel]}>
                        {day}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.hint}>
                Tap the day it comes out. It'll show on your Calendar that day
                each month. Tap again to clear.
              </Text>

              <TouchableOpacity style={styles.saveBtn} onPress={saveBill}>
                <Text style={styles.saveBtnText}>{editingBillId ? 'Save Changes' : 'Add Bill'}</Text>
              </TouchableOpacity>
              {editingBillId ? (
                <TouchableOpacity style={styles.deleteBtn} onPress={deleteBill}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setBillModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={debtModalOpen} animationType="slide" transparent onRequestClose={() => setDebtModalOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>{editingDebtId ? 'Edit Debt' : 'Add Debt'}</Text>

              <Text style={styles.label}>What is it?</Text>
              <TextInput
                style={styles.input}
                value={debtDraft.name}
                onChangeText={(v) => setDebtDraft((d) => ({ ...d, name: v }))}
                placeholder="Credit card, student loan, car..."
                placeholderTextColor="#9aa5b1"
              />

              <Text style={styles.label}>Current balance</Text>
              <TextInput
                style={styles.input}
                value={debtDraft.balance}
                onChangeText={(v) => setDebtDraft((d) => ({ ...d, balance: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>APR (optional)</Text>
              <TextInput
                style={styles.input}
                value={debtDraft.apr}
                onChangeText={(v) => setDebtDraft((d) => ({ ...d, apr: v.replace(/[^0-9.]/g, '') }))}
                placeholder="e.g. 19.99"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>Minimum monthly payment</Text>
              <TextInput
                style={styles.input}
                value={debtDraft.minPayment}
                onChangeText={(v) => setDebtDraft((d) => ({ ...d, minPayment: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />

              <TouchableOpacity style={styles.saveBtn} onPress={saveDebt}>
                <Text style={styles.saveBtnText}>{editingDebtId ? 'Save Changes' : 'Add Debt'}</Text>
              </TouchableOpacity>
              {editingDebtId ? (
                <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteDebt(editingDebtId)}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setDebtModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={goalModalOpen} animationType="slide" transparent onRequestClose={() => setGoalModalOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>{editingGoalId ? 'Edit Goal' : 'Add Goal'}</Text>

              <Text style={styles.label}>What are you saving for?</Text>
              <TextInput
                style={styles.input}
                value={goalDraft.name}
                onChangeText={(v) => setGoalDraft((d) => ({ ...d, name: v }))}
                placeholder="Emergency fund, car, trip..."
                placeholderTextColor="#9aa5b1"
              />

              <Text style={styles.label}>Target amount</Text>
              <TextInput
                style={styles.input}
                value={goalDraft.target}
                onChangeText={(v) => setGoalDraft((d) => ({ ...d, target: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>Already saved</Text>
              <TextInput
                style={styles.input}
                value={goalDraft.saved}
                onChangeText={(v) => setGoalDraft((d) => ({ ...d, saved: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>Putting aside each month</Text>
              <TextInput
                style={styles.input}
                value={goalDraft.monthly}
                onChangeText={(v) => setGoalDraft((d) => ({ ...d, monthly: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />
              <Text style={styles.hint}>
                This comes out of your free money above, so you can see whether
                the plan actually fits before committing to it.
              </Text>

              <TouchableOpacity style={styles.saveBtn} onPress={saveGoal}>
                <Text style={styles.saveBtnText}>{editingGoalId ? 'Save Changes' : 'Add Goal'}</Text>
              </TouchableOpacity>
              {editingGoalId ? (
                <TouchableOpacity style={styles.deleteBtn} onPress={deleteGoal}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setGoalModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  // --- simple money flow ---
  flowHero: {
    backgroundColor: CARD,
    borderRadius: 22,
    padding: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  flowLabel: { color: DIM, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  flowValue: { color: '#4fb894', fontSize: 44, fontWeight: '800', marginTop: 6 },
  flowBar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginTop: 14 },
  flowBarFill: { height: '100%', borderRadius: 4 },
  flowSub: { color: DIM, fontSize: 13, marginTop: 10, lineHeight: 18 },
  flowRow: { flexDirection: 'row', marginBottom: 20 },
  flowChip: {
    flex: 1,
    backgroundColor: CARD,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    marginRight: 10,
  },
  flowChipLabel: { color: DIM, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  flowChipValue: { fontSize: 22, fontWeight: '800', marginTop: 6 },
  flowChipSub: { color: DIM, fontSize: 11, marginTop: 4 },
  outCard: { backgroundColor: CARD, borderRadius: 18, borderWidth: 1, borderColor: BORDER, marginBottom: 22 },
  outRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 14 },
  outRowDivider: { borderTopWidth: 1, borderTopColor: BORDER },
  outIcon: { fontSize: 22, width: 34 },
  outTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 7 },
  outLabel: { color: INK, fontSize: 15, fontWeight: '700' },
  outAmt: { color: INK, fontSize: 15, fontWeight: '800' },
  outBar: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  outBarFill: { height: '100%', borderRadius: 3 },
  outArrow: { color: GOLD, fontSize: 24, marginLeft: 10, marginTop: -2 },
  activityHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  addEntryBtn: { backgroundColor: GOLD, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 8 },
  addEntryText: { color: '#0a1503', fontSize: 14, fontWeight: '800' },
  emptyActivity: { backgroundColor: CARD, borderRadius: 18, padding: 20, borderWidth: 1, borderColor: BORDER, borderStyle: 'dashed' },
  emptyActivityText: { color: DIM, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  dayBlock: { marginBottom: 14 },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, paddingHorizontal: 4 },
  dayLabel: { color: DIM, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  dayNet: { color: DIM, fontSize: 12, fontWeight: '700' },
  dayCard: { backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  entryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 14 },
  entryDivider: { borderTopWidth: 1, borderTopColor: BORDER },
  entryIcon: { fontSize: 20, width: 32 },
  entryNote: { color: INK, fontSize: 15, fontWeight: '600' },
  entryCat: { color: DIM, fontSize: 11, marginTop: 2 },
  entryAmt: { fontSize: 15, fontWeight: '800', marginLeft: 10 },
  earlierBtn: { alignItems: 'center', paddingVertical: 12 },
  earlierText: { color: GOLD, fontSize: 13, fontWeight: '800' },
  typeRow: { flexDirection: 'row', marginBottom: 14 },
  typeBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    paddingVertical: 13,
    alignItems: 'center',
    marginRight: 8,
  },
  typeBtnOut: { backgroundColor: 'rgba(234,90,95,0.85)', borderColor: ROSE },
  typeBtnIn: { backgroundColor: 'rgba(79,158,92,0.9)', borderColor: '#4f9e5c' },
  typeBtnText: { color: INK, fontSize: 15, fontWeight: '800' },
  amountInput: {
    fontSize: 40,
    fontWeight: '800',
    color: INK,
    textAlign: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  catWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  catChip: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  catChipOn: { backgroundColor: GOLD, borderColor: GOLD },
  catChipText: { color: INK, fontSize: 13, fontWeight: '700' },
  header: { paddingHorizontal: 16, paddingTop: 16 },
  pillScroll: { flexGrow: 0, flexShrink: 0 },
  pillBar: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
  },
  pillActive: { backgroundColor: GOLD, borderColor: GOLD },
  pillIcon: { fontSize: 14, marginRight: 6 },
  pillText: { color: INK, fontSize: 13, fontWeight: '600' },
  pillTextActive: { color: '#0a1503', fontWeight: '800' },
  sectionBody: { padding: 16, paddingTop: 6, paddingBottom: 120 },
  groupLabel: { color: DIM, fontSize: 12, fontWeight: '700', letterSpacing: 1.5, marginBottom: 10, marginTop: 4 },
  sectionGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 6 },
  sectionCard: {
    width: '48%',
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: BORDER,
    borderTopWidth: 3,
  },
  sectionCardWide: { width: '100%' },
  sectionCardIcon: { fontSize: 22, marginBottom: 8 },
  sectionCardLabel: { color: DIM, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  sectionCardValue: { color: INK, fontSize: 20, fontWeight: '800', marginTop: 4 },
  sectionCardSub: { color: DIM, fontSize: 12, marginTop: 4 },
  summary: {
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: BORDER,
    borderLeftWidth: 5,
    borderLeftColor: GOLD,
  },
  summaryLabel: { color: DIM, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  summaryValue: { color: INK, fontSize: 34, fontWeight: '800', marginTop: 6 },
  summarySub: { color: DIM, fontSize: 13, marginTop: 6, lineHeight: 18 },
  wishGroupHead: { flexDirection: 'row', alignItems: 'center', paddingBottom: 10 },
  wishDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  wishGroupName: { color: INK, fontSize: 15, fontWeight: '700', flex: 1 },
  wishGroupTotal: { color: INK, fontSize: 15, fontWeight: '800' },
  wishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  wishImg: { width: 48, height: 48, borderRadius: 10, marginRight: 12 },
  wishImgPlaceholder: { backgroundColor: '#13221d', alignItems: 'center', justifyContent: 'center' },
  wishImgLetter: { color: DIM, fontSize: 18, fontWeight: '700' },
  wishTitle: { color: INK, fontSize: 14, fontWeight: '600' },
  wishMeta: { color: DIM, fontSize: 12, marginTop: 3 },
  wishPrice: { color: INK, fontSize: 15, fontWeight: '800', marginLeft: 10 },
  wishPriceNone: { color: DIM, fontSize: 12, fontWeight: '600' },
  wishEmpty: { color: DIM, fontSize: 13, lineHeight: 19 },
  wishChevron: { color: DIM, fontSize: 22, marginLeft: 8, marginTop: -2 },
  wishLinkBtn: { marginLeft: 10, paddingHorizontal: 2 },
  wishLinkText: { fontSize: 17 },
  wishOpenBtn: {
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: CARD,
    marginTop: 4,
    marginBottom: 8,
  },
  wishOpenText: { color: INK, fontSize: 14, fontWeight: '700' },
  wishHint: { color: DIM, fontSize: 12, textAlign: 'center', marginTop: 4, marginBottom: 8 },
  goalsEmpty: {
    alignItems: 'center', paddingVertical: 18, paddingHorizontal: 12,
  },
  goalsEmptyIcon: { fontSize: 26, marginBottom: 6 },
  goalsEmptyTitle: { color: INK, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  goalsEmptyBody: {
    color: DIM, fontSize: 12.5, textAlign: 'center', marginTop: 6, lineHeight: 17, maxWidth: 280,
  },
  goalsEmptyBtn: {
    backgroundColor: GOLD, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10, marginTop: 14,
  },
  goalsEmptyBtnText: { color: '#0a1503', fontSize: 13, fontWeight: '700' },
  heroCard: {
    borderRadius: 20,
    padding: 24,
    marginBottom: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(151,206,76,0.25)',
    overflow: 'hidden',
  },
  heroLabel: { color: DIM, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  heroValue: { color: '#4f9e5c', fontSize: 42, fontWeight: '800', marginTop: 6, marginBottom: 4 },
  statTileRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  statTile: {
    flex: 1,
    backgroundColor: CARD,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: BORDER,
  },
  statTileIcon: { fontSize: 18, marginBottom: 6 },
  statTileLabel: { color: DIM, fontSize: 11, fontWeight: '600', marginBottom: 4 },
  statTileValue: { color: INK, fontSize: 17, fontWeight: '800' },
  breakdownRowIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  rowIcon: { fontSize: 15, marginRight: 10, width: 20, textAlign: 'center' },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  breakdownLabel: { color: DIM, fontSize: 14, flex: 1 },
  negative: { color: ROSE, fontSize: 15, fontWeight: '600' },
  divider: { height: 1, backgroundColor: BORDER, marginVertical: 10 },
  overspent: { color: ROSE },
  splitBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  splitSeg: { height: '100%' },
  legendRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  legend: { fontSize: 11, fontWeight: '700' },
  warning: { color: ROSE, fontSize: 13, marginTop: 12, lineHeight: 19 },
  suggestion: { color: DIM, fontSize: 13, marginTop: 12, lineHeight: 19 },
  addLink: {
    color: GOLD, fontWeight: '800', fontSize: 13,
    borderWidth: 1, borderColor: GOLD, borderRadius: 14,
    paddingHorizontal: 12, paddingVertical: 5, overflow: 'hidden',
  },
  billMeta: { color: DIM, fontSize: 12, marginTop: 2 },
  billMonthly: { color: INK, fontSize: 14, fontWeight: '700' },
  goalRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: BORDER },
  goalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goalPct: { color: GOLD, fontSize: 14, fontWeight: '800' },
  goalBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    marginTop: 8,
  },
  goalBarFill: { height: '100%', borderRadius: 3, backgroundColor: GOLD },
  goalMeta: { color: DIM, fontSize: 12, marginTop: 6 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: CARD,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 40,
    maxHeight: '90%',
  },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: INK, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '600', color: DIM, marginTop: 12, marginBottom: 6 },
  hint: { fontSize: 11, color: DIM, marginTop: 6, lineHeight: 16 },
  input: {
    backgroundColor: '#13221d',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: INK,
  },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayCell: {
    width: 40,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#13221d',
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellSel: { backgroundColor: GOLD, borderColor: GOLD },
  dayCellText: { color: INK, fontSize: 13, fontWeight: '600' },
  dayCellTextSel: { color: '#0a1503', fontWeight: '800' },
  freqRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  freqChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: '#13221d',
    borderWidth: 1,
    borderColor: BORDER,
  },
  freqChipSel: { backgroundColor: GOLD, borderColor: GOLD },
  freqChipText: { color: INK, fontSize: 13, fontWeight: '600' },
  freqChipTextSel: { color: '#0a1503', fontWeight: '800' },
  saveBtn: {
    backgroundColor: GOLD,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  saveBtnText: { color: '#0a1503', fontSize: 16, fontWeight: '700' },
  deleteBtn: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  deleteBtnText: { color: ROSE, fontSize: 14, fontWeight: '600' },
  cancelBtn: { paddingVertical: 10, alignItems: 'center', marginTop: 2 },
  cancelBtnText: { color: DIM, fontSize: 14 },
});

