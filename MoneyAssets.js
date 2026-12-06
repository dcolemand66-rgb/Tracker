import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { shared, GOLD, ROSE, INK, DIM, CARD, BORDER, JADE } from './theme';

// Vehicles and Home: each is a thing you own, usually with a loan on it,
// plus a running cost to keep it. The point of this section is that it is
// a living record - log a payment and the loan balance actually drops
// (interest split out properly), log a repair and it counts toward what
// the thing really costs you - instead of a static list of numbers.

function makeId() {
  return 'asset' + Date.now() + Math.random().toString(36).slice(2, 8);
}

function money(n) {
  const v = Number(n) || 0;
  return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function money0(n) {
  const v = Number(n) || 0;
  return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

const TYPES = {
  vehicle: {
    icon: '🚗',
    title: 'Vehicles',
    addLabel: 'Add vehicle',
    namePlaceholder: '2021 Honda Civic',
    valueLabel: 'Current value',
    categories: ['Gas', 'Maintenance', 'Repair', 'Registration', 'Insurance', 'Other'],
    fields: [
      { key: 'value', label: 'Current value (what it would sell for)' },
      { key: 'mileage', label: 'Mileage (optional)', int: true },
      { key: 'balance', label: 'Loan balance (0 if paid off)' },
      { key: 'apr', label: 'Loan APR %' },
      { key: 'payment', label: 'Monthly loan payment' },
      { key: 'insurance', label: 'Insurance per month' },
    ],
  },
  home: {
    icon: '🏠',
    title: 'Home',
    addLabel: 'Add home',
    namePlaceholder: 'Main house',
    valueLabel: 'Home value',
    categories: ['Repair', 'Maintenance', 'Utilities', 'Improvement', 'Tax', 'Other'],
    fields: [
      { key: 'value', label: 'Estimated home value' },
      { key: 'balance', label: 'Mortgage balance (0 if paid off)' },
      { key: 'apr', label: 'Mortgage interest rate %' },
      { key: 'payment', label: 'Monthly mortgage payment (principal + interest)' },
      { key: 'propertyTax', label: 'Property tax per year' },
      { key: 'insurance', label: 'Homeowners insurance per year' },
      { key: 'hoa', label: 'HOA per month' },
    ],
  },
};

// What it costs each month just to have it, before any one-off repairs.
export function assetMonthlyCost(a) {
  const n = (k) => Number(a[k]) || 0;
  if (a.type === 'home') {
    return n('payment') + n('propertyTax') / 12 + n('insurance') / 12 + n('hoa');
  }
  return n('payment') + n('insurance');
}

function monthlyInterest(a) {
  return ((Number(a.balance) || 0) * (Number(a.apr) || 0)) / 100 / 12;
}

// Months until the loan is gone at the current payment. Returns null when
// there's no loan, Infinity when the payment doesn't even cover interest.
function monthsToPayoff(a) {
  const B = Number(a.balance) || 0;
  const P = Number(a.payment) || 0;
  if (B <= 0) return null;
  if (P <= 0) return Infinity;
  const r = (Number(a.apr) || 0) / 100 / 12;
  if (r === 0) return Math.ceil(B / P);
  if (P <= B * r) return Infinity;
  return Math.ceil(-Math.log(1 - (r * B) / P) / Math.log(1 + r));
}

function payoffLabel(months) {
  if (months === null) return 'Paid off';
  if (months === Infinity) return 'Payment too low to pay it off';
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  const when = d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  const y = Math.floor(months / 12);
  const m = months % 12;
  const span = [y ? `${y}y` : '', m ? `${m}m` : ''].filter(Boolean).join(' ');
  return `${span} left - ${when}`;
}

function totalInterestLeft(a) {
  const months = monthsToPayoff(a);
  if (months === null || months === Infinity) return null;
  const total = months * (Number(a.payment) || 0);
  // The last payment is usually smaller, so this is a slight overestimate.
  return Math.max(0, total - (Number(a.balance) || 0));
}

function isThisMonth(iso) {
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}
function isThisYear(iso) {
  return new Date(iso).getFullYear() === new Date().getFullYear();
}

function emptyDraft(type) {
  const d = { name: '', inBudget: false };
  TYPES[type].fields.forEach((f) => {
    d[f.key] = '';
  });
  return d;
}

export default function MoneyAssets({ assets, setAssets }) {
  const list = assets || [];

  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editType, setEditType] = useState('vehicle');
  const [draft, setDraft] = useState(emptyDraft('vehicle'));

  const [detailId, setDetailId] = useState(null);

  const [entryOpen, setEntryOpen] = useState(false);
  const [entryKind, setEntryKind] = useState('payment');
  const [entryDraft, setEntryDraft] = useState({ amount: '', category: '', note: '', mileage: '' });

  const detail = list.find((a) => a.id === detailId) || null;

  function openAdd(type) {
    setEditingId(null);
    setEditType(type);
    setDraft(emptyDraft(type));
    setEditOpen(true);
  }
  function openEdit(a) {
    setEditingId(a.id);
    setEditType(a.type);
    const d = emptyDraft(a.type);
    d.name = a.name || '';
    d.inBudget = !!a.inBudget;
    TYPES[a.type].fields.forEach((f) => {
      d[f.key] = a[f.key] ? String(a[f.key]) : '';
    });
    setDraft(d);
    setEditOpen(true);
  }
  function saveAsset() {
    const name = draft.name.trim();
    if (!name) {
      Alert.alert('Name required', 'Give it a name so you can find it later.');
      return;
    }
    const built = { name, inBudget: !!draft.inBudget };
    TYPES[editType].fields.forEach((f) => {
      built[f.key] = Number(draft[f.key]) || 0;
    });

    if (editingId) {
      setAssets((prev) =>
        (prev || []).map((a) => {
          if (a.id !== editingId) return a;
          const next = { ...a, ...built };
          // A changed value is worth remembering - it's how you see
          // whether the thing is gaining or losing value over time.
          if (built.value && built.value !== a.value) {
            next.log = [
              { id: makeId(), kind: 'value', amount: built.value, date: new Date().toISOString() },
              ...(a.log || []),
            ];
          }
          return next;
        })
      );
    } else {
      const fresh = {
        id: makeId(),
        type: editType,
        ...built,
        log: built.value
          ? [{ id: makeId(), kind: 'value', amount: built.value, date: new Date().toISOString() }]
          : [],
      };
      setAssets((prev) => [...(prev || []), fresh]);
    }
    setEditOpen(false);
  }
  function deleteAsset(id) {
    Alert.alert('Delete this?', 'Its payment and expense history goes with it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setAssets((prev) => (prev || []).filter((a) => a.id !== id));
          setEditOpen(false);
          setDetailId(null);
        },
      },
    ]);
  }

  function openEntry(kind, a) {
    setEntryKind(kind);
    setEntryDraft({
      amount: kind === 'payment' && a.payment ? String(a.payment) : '',
      category: kind === 'expense' ? TYPES[a.type].categories[0] : '',
      note: '',
      mileage: '',
    });
    setEntryOpen(true);
  }
  function saveEntry() {
    if (!detail) return;
    const amount = Number(entryDraft.amount) || 0;
    if (amount <= 0) {
      Alert.alert('Amount needed', 'Enter how much it was.');
      return;
    }
    const now = new Date().toISOString();
    setAssets((prev) =>
      (prev || []).map((a) => {
        if (a.id !== detail.id) return a;
        if (entryKind === 'payment') {
          // Real amortisation: this month's interest comes off the top of
          // the payment, and only the rest reduces what you owe.
          const balance = Number(a.balance) || 0;
          const interest = Math.min(monthlyInterest(a), amount);
          const principal = Math.min(balance, amount - interest);
          return {
            ...a,
            balance: Math.max(0, balance - principal),
            log: [
              { id: makeId(), kind: 'payment', amount, interest, principal, date: now, note: entryDraft.note.trim() },
              ...(a.log || []),
            ],
          };
        }
        const mileage = Number(entryDraft.mileage) || 0;
        return {
          ...a,
          mileage: mileage > (a.mileage || 0) ? mileage : a.mileage,
          log: [
            {
              id: makeId(),
              kind: 'expense',
              amount,
              category: entryDraft.category,
              note: entryDraft.note.trim(),
              mileage: mileage || undefined,
              date: now,
            },
            ...(a.log || []),
          ],
        };
      })
    );
    setEntryOpen(false);
  }
  function deleteEntry(entry) {
    Alert.alert('Remove this entry?', entry.kind === 'payment' ? 'The loan balance will be put back.' : '', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          setAssets((prev) =>
            (prev || []).map((a) => {
              if (a.id !== detailId) return a;
              const next = { ...a, log: (a.log || []).filter((e) => e.id !== entry.id) };
              if (entry.kind === 'payment') next.balance = (Number(a.balance) || 0) + (entry.principal || 0);
              return next;
            })
          ),
      },
    ]);
  }

  function renderCard(a) {
    const value = Number(a.value) || 0;
    const balance = Number(a.balance) || 0;
    const equity = value - balance;
    const months = monthsToPayoff(a);
    const original = (a.log || []).filter((e) => e.kind === 'payment').reduce((s, e) => s + (e.principal || 0), 0) + balance;
    const paidPct = original > 0 ? Math.min(100, Math.round(((original - balance) / original) * 100)) : 100;
    return (
      <TouchableOpacity key={a.id} style={styles.card} onPress={() => setDetailId(a.id)}>
        <View style={styles.cardHead}>
          <Text style={styles.cardName}>
            {TYPES[a.type].icon} {a.name}
          </Text>
          <Text style={[styles.cardEquity, equity < 0 && { color: ROSE }]}>{money0(equity)}</Text>
        </View>
        <Text style={styles.meta}>
          Equity - worth {money0(value)}
          {balance > 0 ? `, owe ${money0(balance)}` : ', no loan'}
        </Text>
        {balance > 0 ? (
          <>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${paidPct}%` }]} />
            </View>
            <Text style={styles.meta}>
              {paidPct}% paid down - {payoffLabel(months)}
            </Text>
          </>
        ) : null}
        <Text style={styles.meta}>Costs {money0(assetMonthlyCost(a))}/mo to keep</Text>
      </TouchableOpacity>
    );
  }

  function renderSection(type) {
    const items = list.filter((a) => a.type === type);
    const t = TYPES[type];
    return (
      <View style={shared.block} key={type}>
        <View style={shared.blockHead}>
          <Text style={shared.blockTitle}>
            {t.icon} {t.title}
          </Text>
          <TouchableOpacity onPress={() => openAdd(type)}>
            <Text style={styles.addLink}>+ Add</Text>
          </TouchableOpacity>
        </View>
        {items.length === 0 ? (
          <TouchableOpacity onPress={() => openAdd(type)}>
            <Text style={shared.tagline}>
              {type === 'vehicle'
                ? 'Add a car or truck to track its loan, what you owe vs what it is worth, and what it really costs.'
                : 'Add your home to track equity, the mortgage payoff, and the cost of keeping it up.'}
            </Text>
          </TouchableOpacity>
        ) : (
          items.map(renderCard)
        )}
      </View>
    );
  }

  function renderDetail() {
    if (!detail) return null;
    const a = detail;
    const t = TYPES[a.type];
    const log = a.log || [];
    const expenses = log.filter((e) => e.kind === 'expense');
    const payments = log.filter((e) => e.kind === 'payment');
    const spendMonth = expenses.filter((e) => isThisMonth(e.date)).reduce((s, e) => s + e.amount, 0);
    const spendYear = expenses.filter((e) => isThisYear(e.date)).reduce((s, e) => s + e.amount, 0);
    const interestPaid = payments.reduce((s, e) => s + (e.interest || 0), 0);
    const interestLeft = totalInterestLeft(a);
    const months = monthsToPayoff(a);
    const value = Number(a.value) || 0;
    const balance = Number(a.balance) || 0;
    const ltv = value > 0 && balance > 0 ? Math.round((balance / value) * 100) : null;
    const thisMonthInterest = monthlyInterest(a);

    // Value over time, oldest to newest, from the value entries.
    const valueTrail = log.filter((e) => e.kind === 'value').slice().reverse();
    const firstValue = valueTrail.length > 1 ? valueTrail[0].amount : null;
    const valueChange = firstValue !== null ? value - firstValue : null;

    return (
      <Modal visible animationType="slide" transparent onRequestClose={() => setDetailId(null)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={styles.cardHead}>
                <Text style={styles.sheetTitle}>
                  {t.icon} {a.name}
                </Text>
                <TouchableOpacity onPress={() => openEdit(a)}>
                  <Text style={styles.addLink}>Edit</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.statRow}>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>Worth</Text>
                  <Text style={styles.statValue}>{money0(value)}</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>Owe</Text>
                  <Text style={[styles.statValue, balance > 0 && { color: ROSE }]}>{money0(balance)}</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>Equity</Text>
                  <Text style={[styles.statValue, { color: value - balance >= 0 ? JADE : ROSE }]}>
                    {money0(value - balance)}
                  </Text>
                </View>
              </View>

              {valueChange !== null ? (
                <Text style={styles.meta}>
                  Value {valueChange >= 0 ? 'up' : 'down'} {money0(Math.abs(valueChange))} since you started tracking
                </Text>
              ) : null}
              {a.type === 'vehicle' && a.mileage ? (
                <Text style={styles.meta}>{money0(a.mileage)} miles</Text>
              ) : null}

              {balance > 0 ? (
                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>Loan</Text>
                  <Text style={styles.meta}>{payoffLabel(months)}</Text>
                  <Text style={styles.meta}>
                    About {money(thisMonthInterest)} of your next payment is interest
                    {a.payment ? `, ${money(Math.max(0, a.payment - thisMonthInterest))} goes to the balance` : ''}
                  </Text>
                  {interestLeft !== null ? (
                    <Text style={styles.meta}>About {money0(interestLeft)} in interest left at this pace</Text>
                  ) : null}
                  {ltv !== null ? <Text style={styles.meta}>Loan is {ltv}% of what it is worth</Text> : null}
                  {interestPaid > 0 ? (
                    <Text style={styles.meta}>{money(interestPaid)} interest paid since you started logging</Text>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.panel}>
                <Text style={styles.panelTitle}>Upkeep spending</Text>
                <Text style={styles.meta}>
                  {money(spendMonth)} this month - {money(spendYear)} this year
                </Text>
                <Text style={styles.meta}>Fixed cost to own: {money(assetMonthlyCost(a))}/mo</Text>
              </View>

              <View style={styles.actionRow}>
                {balance > 0 ? (
                  <TouchableOpacity style={styles.actionBtn} onPress={() => openEntry('payment', a)}>
                    <Text style={styles.actionBtnText}>Log payment</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={styles.actionBtn} onPress={() => openEntry('expense', a)}>
                  <Text style={styles.actionBtnText}>Add expense</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.panelTitle, { marginTop: 18 }]}>History</Text>
              {log.filter((e) => e.kind !== 'value').length === 0 ? (
                <Text style={styles.meta}>Payments and expenses you log will show up here.</Text>
              ) : (
                log
                  .filter((e) => e.kind !== 'value')
                  .slice(0, 30)
                  .map((e) => (
                    <TouchableOpacity key={e.id} style={shared.row} onLongPress={() => deleteEntry(e)}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.entryTitle}>
                          {e.kind === 'payment' ? 'Loan payment' : e.category || 'Expense'}
                          {e.note ? ` - ${e.note}` : ''}
                        </Text>
                        <Text style={styles.meta}>
                          {new Date(e.date).toLocaleDateString()}
                          {e.kind === 'payment' ? ` - ${money(e.principal)} to balance, ${money(e.interest)} interest` : ''}
                          {e.mileage ? ` - ${money0(e.mileage)} mi` : ''}
                        </Text>
                      </View>
                      <Text style={styles.entryAmount}>{money(e.amount)}</Text>
                    </TouchableOpacity>
                  ))
              )}
              {log.some((e) => e.kind !== 'value') ? (
                <Text style={styles.hint}>Press and hold an entry to remove it.</Text>
              ) : null}

              <TouchableOpacity style={styles.cancelBtn} onPress={() => setDetailId(null)}>
                <Text style={styles.cancelBtnText}>Close</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  const cfg = TYPES[editType];

  return (
    <>
      {renderSection('vehicle')}
      {renderSection('home')}

      {renderDetail()}

      <Modal visible={editOpen} animationType="slide" transparent onRequestClose={() => setEditOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>{editingId ? `Edit ${cfg.title}` : cfg.addLabel}</Text>

              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={draft.name}
                onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))}
                placeholder={cfg.namePlaceholder}
                placeholderTextColor="#9aa5b1"
              />

              {cfg.fields.map((f) => (
                <View key={f.key}>
                  <Text style={styles.label}>{f.label}</Text>
                  <TextInput
                    style={styles.input}
                    value={draft[f.key]}
                    onChangeText={(v) => setDraft((d) => ({ ...d, [f.key]: v.replace(/[^0-9.]/g, '') }))}
                    placeholder="0"
                    placeholderTextColor="#9aa5b1"
                    keyboardType="decimal-pad"
                  />
                </View>
              ))}

              <TouchableOpacity
                style={[styles.toggleRow, draft.inBudget && styles.toggleRowOn]}
                onPress={() => setDraft((d) => ({ ...d, inBudget: !d.inBudget }))}
              >
                <Text style={styles.toggleText}>{draft.inBudget ? '✓ ' : ''}Count its monthly cost in my budget</Text>
              </TouchableOpacity>
              <Text style={styles.hint}>
                Leave this off if the payment is already listed under Bills or Debts, so it is not counted twice.
              </Text>

              <TouchableOpacity style={styles.saveBtn} onPress={saveAsset}>
                <Text style={styles.saveBtnText}>{editingId ? 'Save Changes' : cfg.addLabel}</Text>
              </TouchableOpacity>
              {editingId ? (
                <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteAsset(editingId)}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={entryOpen} animationType="slide" transparent onRequestClose={() => setEntryOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>{entryKind === 'payment' ? 'Log loan payment' : 'Add expense'}</Text>

              <Text style={styles.label}>Amount</Text>
              <TextInput
                style={styles.input}
                value={entryDraft.amount}
                onChangeText={(v) => setEntryDraft((d) => ({ ...d, amount: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />

              {entryKind === 'expense' && detail ? (
                <>
                  <Text style={styles.label}>Category</Text>
                  <View style={styles.chipRow}>
                    {TYPES[detail.type].categories.map((c) => (
                      <TouchableOpacity
                        key={c}
                        style={[styles.chip, entryDraft.category === c && styles.chipSel]}
                        onPress={() => setEntryDraft((d) => ({ ...d, category: c }))}
                      >
                        <Text style={[styles.chipText, entryDraft.category === c && styles.chipTextSel]}>{c}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {detail.type === 'vehicle' ? (
                    <>
                      <Text style={styles.label}>Mileage right now (optional)</Text>
                      <TextInput
                        style={styles.input}
                        value={entryDraft.mileage}
                        onChangeText={(v) => setEntryDraft((d) => ({ ...d, mileage: v.replace(/[^0-9]/g, '') }))}
                        placeholder="e.g. 48200"
                        placeholderTextColor="#9aa5b1"
                        keyboardType="number-pad"
                      />
                    </>
                  ) : null}
                </>
              ) : (
                <Text style={styles.hint}>
                  Interest for the month comes off first, and the rest lowers your balance.
                </Text>
              )}

              <Text style={styles.label}>Note (optional)</Text>
              <TextInput
                style={styles.input}
                value={entryDraft.note}
                onChangeText={(v) => setEntryDraft((d) => ({ ...d, note: v }))}
                placeholder={entryKind === 'payment' ? 'Extra principal, etc.' : 'Oil change, new tires...'}
                placeholderTextColor="#9aa5b1"
              />

              <TouchableOpacity style={styles.saveBtn} onPress={saveEntry}>
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEntryOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  addLink: {
    color: GOLD, fontWeight: '800', fontSize: 13,
    borderWidth: 1, borderColor: GOLD, borderRadius: 14,
    paddingHorizontal: 12, paddingVertical: 5, overflow: 'hidden',
  },
  card: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardName: { color: INK, fontSize: 15, fontWeight: '700', flex: 1 },
  cardEquity: { color: JADE, fontSize: 16, fontWeight: '800' },
  meta: { color: DIM, fontSize: 12, marginTop: 3, lineHeight: 17 },
  barTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    marginTop: 8,
  },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: GOLD },
  statRow: { flexDirection: 'row', gap: 10, marginTop: 6, marginBottom: 6 },
  stat: {
    flex: 1,
    backgroundColor: '#0b1411',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  statLabel: { color: DIM, fontSize: 11, fontWeight: '600' },
  statValue: { color: INK, fontSize: 16, fontWeight: '800', marginTop: 4 },
  panel: {
    backgroundColor: '#0b1411',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  panelTitle: { color: GOLD, fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1,
    backgroundColor: GOLD,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  actionBtnText: { color: '#0a1503', fontSize: 14, fontWeight: '700' },
  entryTitle: { color: INK, fontSize: 14, fontWeight: '600' },
  entryAmount: { color: INK, fontSize: 14, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: CARD,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 40,
    maxHeight: '92%',
  },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: INK, marginBottom: 12, flex: 1 },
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: '#13221d',
    borderWidth: 1,
    borderColor: BORDER,
  },
  chipSel: { backgroundColor: GOLD, borderColor: GOLD },
  chipText: { color: INK, fontSize: 13, fontWeight: '600' },
  chipTextSel: { color: '#0a1503', fontWeight: '800' },
  toggleRow: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#13221d',
    borderWidth: 1,
    borderColor: BORDER,
  },
  toggleRowOn: { borderColor: GOLD },
  toggleText: { color: INK, fontSize: 14, fontWeight: '600' },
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
