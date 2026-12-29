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
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import VoiceMicButton from './VoiceMicButton';
import { shared, GOLD, ROSE, INK, DIM, CARD, BORDER, INPUT_BG, JADE_LIGHT } from './theme';
import { scheduleTodoNotification, cancelTodoNotification } from './notifications';
import {
  dateKey,
  addDays,
  dueInfo,
  fmtTime12,
  timeToDate,
  dateToTime,
  sortTasks,
} from './taskUtils';

function makeId() {
  return 'td' + Date.now() + Math.random().toString(36).slice(2, 8);
}

const SECTION_COLORS = {
  overdue: ROSE,
  today: GOLD,
  upcoming: '#6db8f2',
  someday: DIM,
};

export default function TasksScreen({ todoItems, setTodoItems }) {
  const items = todoItems || [];
  const todayKey = dateKey();

  // quick add
  const [text, setText] = useState('');
  const [due, setDue] = useState(todayKey);
  const [time, setTime] = useState('');
  const [listening, setListening] = useState(false); // quick-add mic is live
  const [picker, setPicker] = useState(null); // 'quickDate' | 'quickTime' | 'editDate' | 'editTime'

  // edit sheet
  const [editing, setEditing] = useState(null); // task id
  const [edit, setEdit] = useState({ text: '', notes: '', dueDate: '', reminderTime: '', priority: false });

  const [doneOpen, setDoneOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  // ---- derived ----
  const open = items.filter((t) => !t.done);
  const done = items.filter((t) => t.done);
  const weekEnd = addDays(todayKey, 7);
  const overdue = sortTasks(open.filter((t) => t.dueDate && t.dueDate < todayKey));
  const today = sortTasks(open.filter((t) => t.dueDate === todayKey));
  const upcoming = sortTasks(open.filter((t) => t.dueDate && t.dueDate > todayKey && t.dueDate <= weekEnd));
  const someday = sortTasks(open.filter((t) => !t.dueDate || t.dueDate > weekEnd));
  const doneSorted = [...done].sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));

  const todayDone = done.filter((t) => t.dueDate === todayKey).length;
  const todayTotal = overdue.length + today.length + todayDone;
  const pct = todayTotal ? Math.round((todayDone / todayTotal) * 100) : 0;

  // ---- actions ----
  async function addTask() {
    const t = text.trim();
    if (!t) return;
    const dueDate = due || (time ? todayKey : '');
    const task = {
      id: makeId(),
      text: t,
      dueDate,
      reminderTime: time,
      notes: '',
      done: false,
      priority: false,
      addedAt: Date.now(),
      reminderNotificationId: null,
    };
    if (time && dueDate) task.reminderNotificationId = await scheduleTodoNotification(task);
    setTodoItems((prev) => [...(prev || []), task]);
    setText('');
    setTime('');
    setDue(todayKey);
  }

  function toggleDone(t) {
    const nowDone = !t.done;
    if (nowDone) cancelTodoNotification(t);
    setTodoItems((prev) =>
      (prev || []).map((x) => (x.id === t.id ? { ...x, done: nowDone, doneAt: nowDone ? Date.now() : null } : x))
    );
  }

  function togglePriority(t) {
    setTodoItems((prev) => (prev || []).map((x) => (x.id === t.id ? { ...x, priority: !x.priority } : x)));
  }

  async function snooze(t) {
    await cancelTodoNotification(t);
    const next = { ...t, dueDate: addDays(todayKey, 1), reminderNotificationId: null };
    if (next.reminderTime) next.reminderNotificationId = await scheduleTodoNotification(next);
    setTodoItems((prev) => (prev || []).map((x) => (x.id === t.id ? next : x)));
  }

  function openEdit(t) {
    setEditing(t.id);
    setEdit({
      text: t.text || '',
      notes: t.notes || '',
      dueDate: t.dueDate || '',
      reminderTime: t.reminderTime || '',
      priority: !!t.priority,
    });
  }

  async function saveEdit() {
    const t = items.find((x) => x.id === editing);
    if (!t) {
      setEditing(null);
      return;
    }
    const newText = edit.text.trim();
    if (!newText) {
      Alert.alert('Text required', 'What do you need to do?');
      return;
    }
    await cancelTodoNotification(t);
    const dueDate = edit.dueDate || (edit.reminderTime ? todayKey : '');
    const next = {
      ...t,
      text: newText,
      notes: edit.notes.trim(),
      dueDate,
      reminderTime: edit.reminderTime,
      priority: edit.priority,
      reminderNotificationId: null,
    };
    if (!next.done && next.reminderTime && next.dueDate) {
      next.reminderNotificationId = await scheduleTodoNotification(next);
    }
    setTodoItems((prev) => (prev || []).map((x) => (x.id === t.id ? next : x)));
    setEditing(null);
  }

  function deleteTask() {
    const t = items.find((x) => x.id === editing);
    Alert.alert('Delete task?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (t) cancelTodoNotification(t);
          setTodoItems((prev) => (prev || []).filter((x) => x.id !== editing));
          setEditing(null);
        },
      },
    ]);
  }

  function deleteById(t) {
    Alert.alert('Delete task?', '"' + t.text + '" will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          cancelTodoNotification(t);
          setExpandedId(null);
          setTodoItems((prev) => (prev || []).filter((x) => x.id !== t.id));
        },
      },
    ]);
  }

  function clearDone() {
    Alert.alert('Clear completed?', 'Removes all ' + done.length + ' completed tasks.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => setTodoItems((prev) => (prev || []).filter((x) => !x.done)),
      },
    ]);
  }

  function onPickerChange(e, d) {
    const which = picker;
    setPicker(null);
    if (e.type === 'dismissed' || !d) return;
    if (which === 'quickDate') setDue(dateKey(d));
    else if (which === 'quickTime') setTime(dateToTime(d));
    else if (which === 'editDate') setEdit((p) => ({ ...p, dueDate: dateKey(d) }));
    else if (which === 'editTime') setEdit((p) => ({ ...p, reminderTime: dateToTime(d) }));
  }

  function pickerValue() {
    if (picker === 'quickDate') return new Date(due + 'T00:00:00');
    if (picker === 'editDate') return new Date((edit.dueDate || todayKey) + 'T00:00:00');
    if (picker === 'quickTime') return timeToDate(time);
    return timeToDate(edit.reminderTime);
  }

  // ---- pieces ----
  function renderRow(t, section, index) {
    const di = dueInfo(t.dueDate);
    const open = expandedId === t.id;
    const late = section === 'overdue';
    return (
      <View key={t.id} style={[styles.rowWrap, index > 0 && styles.rowDivider]}>
        <View style={styles.row}>
          <TouchableOpacity
            style={[styles.check, { borderColor: late ? ROSE : GOLD }, t.done && styles.checkDone]}
            onPress={() => toggleDone(t)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {t.done ? <Text style={styles.checkMark}>✓</Text> : null}
          </TouchableOpacity>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={0.7}
            onPress={() => setExpandedId(open ? null : t.id)}
          >
            <Text style={[styles.rowText, t.done && styles.rowTextDone]}>{t.text}</Text>
            {!t.done && (di || t.reminderTime || t.notes) ? (
              <Text style={styles.meta}>
                {di ? (
                  <Text style={{ color: di.tone === 'bad' ? ROSE : di.tone === 'gold' ? GOLD : DIM, fontWeight: '700' }}>
                    {di.text}
                  </Text>
                ) : null}
                {di && t.reminderTime ? '  ·  ' : ''}
                {t.reminderTime ? '⏰ ' + fmtTime12(t.reminderTime) : ''}
                {(di || t.reminderTime) && t.notes ? '  ·  ' : ''}
                {t.notes ? '📝' : ''}
              </Text>
            ) : null}
          </TouchableOpacity>
          {t.priority && !t.done ? <Text style={styles.starOn}>★</Text> : null}
        </View>
        {open ? (
          <View style={styles.actions}>
            {t.done ? (
              <TouchableOpacity style={styles.action} onPress={() => toggleDone(t)}>
                <Text style={styles.actionText}>↩ Undo</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity style={styles.action} onPress={() => togglePriority(t)}>
                  <Text style={styles.actionText}>{t.priority ? '★ Important' : '☆ Important'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.action}
                  onPress={() => {
                    snooze(t);
                    setExpandedId(null);
                  }}
                >
                  <Text style={styles.actionText}>→ Tomorrow</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.action} onPress={() => openEdit(t)}>
                  <Text style={styles.actionText}>✎ Edit</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity style={styles.action} onPress={() => deleteById(t)}>
              <Text style={[styles.actionText, { color: ROSE }]}>🗑 Delete</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    );
  }

  function renderSection(key, title, list) {
    if (list.length === 0) return null;
    const color = SECTION_COLORS[key];
    return (
      <View key={key} style={styles.section}>
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, { color }]}>{title}</Text>
          <Text style={styles.sectionCount}>{list.length}</Text>
          <View style={styles.sectionLine} />
        </View>
        <View style={styles.group}>{list.map((t, i) => renderRow(t, key, i))}</View>
      </View>
    );
  }

  const heroLate = overdue.length > 0;
  const heroText = heroLate
    ? overdue.length + (overdue.length === 1 ? ' task is overdue' : ' tasks are overdue')
    : today.length > 0
    ? today.length + (today.length === 1 ? ' task today' : ' tasks today')
    : open.length > 0
    ? 'Nothing due today'
    : 'All clear 🎉';

  const isCustomDue = !!due && due !== todayKey && due !== addDays(todayKey, 1);
  const dueLabel = isCustomDue ? (dueInfo(due) || {}).text : 'Pick date';

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {/* Summary */}
        <View style={styles.hero}>
          <Text style={styles.heroDate}>
            {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </Text>
          <Text style={[styles.heroTitle, heroLate && { color: ROSE }]}>{heroText}</Text>
          {todayTotal > 0 ? (
            <View style={styles.heroProgress}>
              <View style={styles.heroBar}>
                <View style={[styles.heroBarFill, { width: pct + '%' }]} />
              </View>
              <Text style={styles.heroCount}>
                {todayDone}/{todayTotal}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Quick add */}
        <View style={styles.addRow}>
          <TextInput
            style={styles.addInput}
            value={text}
            onChangeText={setText}
            placeholder="Add a task..."
            placeholderTextColor="#7c7466"
            onSubmitEditing={addTask}
            returnKeyType="done"
          />
          <VoiceMicButton value={text} onChange={setText} onListeningChange={setListening} style={styles.micBtn} />
          <TouchableOpacity
            style={[styles.addBtn, !text.trim() && { opacity: 0.35 }]}
            onPress={addTask}
            disabled={!text.trim()}
          >
            <Text style={styles.addBtnText}>＋</Text>
          </TouchableOpacity>
        </View>
        {listening ? <Text style={styles.listeningText}>🎙️ Listening… speak your task, tap ⏹ when done</Text> : null}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipScroll}
          contentContainerStyle={styles.chipRow}
        >
          <TouchableOpacity style={[styles.chipBtn, due === todayKey && styles.chipOn]} onPress={() => setDue(todayKey)}>
            <Text style={[styles.chipText, due === todayKey && styles.chipTextOn]}>Today</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chipBtn, due === addDays(todayKey, 1) && styles.chipOn]}
            onPress={() => setDue(addDays(todayKey, 1))}
          >
            <Text style={[styles.chipText, due === addDays(todayKey, 1) && styles.chipTextOn]}>Tomorrow</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.chipBtn, isCustomDue && styles.chipOn]} onPress={() => setPicker('quickDate')}>
            <Text style={[styles.chipText, isCustomDue && styles.chipTextOn]}>📅 {dueLabel}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chipBtn, !due && styles.chipOn]}
            onPress={() => {
              setDue('');
              setTime('');
            }}
          >
            <Text style={[styles.chipText, !due && styles.chipTextOn]}>No date</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chipBtn, !!time && styles.chipOn]}
            onPress={() => setPicker('quickTime')}
            onLongPress={() => setTime('')}
          >
            <Text style={[styles.chipText, !!time && styles.chipTextOn]}>⏰ {time ? fmtTime12(time) : 'Remind me'}</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Sections */}
        {renderSection('overdue', 'Overdue', overdue)}
        {renderSection('today', 'Today', today)}
        {renderSection('upcoming', 'Coming up', upcoming)}
        {renderSection('someday', 'Someday', someday)}

        {open.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>✅</Text>
            <Text style={styles.emptyTitle}>Nothing to do</Text>
            <Text style={styles.emptyText}>Type a task above. Add a reminder and it will buzz you at that time.</Text>
          </View>
        ) : null}

        {/* Done */}
        {done.length > 0 ? (
          <View style={styles.section}>
            <TouchableOpacity style={styles.sectionHead} onPress={() => setDoneOpen((v) => !v)} activeOpacity={0.8}>
              <Text style={[styles.sectionTitle, { color: JADE_LIGHT }]}>Completed</Text>
              <Text style={styles.sectionCount}>{done.length}</Text>
              <View style={styles.sectionLine} />
              <Text style={styles.doneArrow}>{doneOpen ? '▴' : '▾'}</Text>
            </TouchableOpacity>
            {doneOpen ? (
              <>
                <View style={styles.group}>{doneSorted.slice(0, 30).map((t, i) => renderRow(t, 'done', i))}</View>
                <TouchableOpacity style={styles.clearBtn} onPress={clearDone}>
                  <Text style={styles.clearBtnText}>Clear completed</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* Edit sheet */}
      <Modal visible={!!editing} animationType="slide" transparent onRequestClose={() => setEditing(null)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.sheetTitle}>Edit task</Text>

              <View style={styles.labelRow}>
                <Text style={[styles.label, { flex: 1 }]}>Task</Text>
                <VoiceMicButton
                  size={34}
                  value={edit.text}
                  onChange={(v) => setEdit((p) => ({ ...p, text: v }))}
                />
              </View>
              <TextInput
                style={styles.input}
                value={edit.text}
                onChangeText={(v) => setEdit((p) => ({ ...p, text: v }))}
                placeholder="What do you need to do?"
                placeholderTextColor="#7c7466"
              />

              <View style={styles.labelRow}>
                <Text style={[styles.label, { flex: 1 }]}>Notes</Text>
                <VoiceMicButton
                  size={34}
                  continuous
                  value={edit.notes}
                  onChange={(v) => setEdit((p) => ({ ...p, notes: v }))}
                />
              </View>
              <TextInput
                style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
                value={edit.notes}
                onChangeText={(v) => setEdit((p) => ({ ...p, notes: v }))}
                placeholder="Details (optional)"
                placeholderTextColor="#7c7466"
                multiline
              />

              <Text style={styles.label}>Due</Text>
              <View style={styles.quickRow}>
                <TouchableOpacity
                  style={[styles.quick, edit.dueDate === todayKey && styles.quickOn]}
                  onPress={() => setEdit((p) => ({ ...p, dueDate: todayKey }))}
                >
                  <Text style={[styles.quickText, edit.dueDate === todayKey && styles.quickTextOn]}>Today</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.quick, edit.dueDate === addDays(todayKey, 1) && styles.quickOn]}
                  onPress={() => setEdit((p) => ({ ...p, dueDate: addDays(todayKey, 1) }))}
                >
                  <Text style={[styles.quickText, edit.dueDate === addDays(todayKey, 1) && styles.quickTextOn]}>Tomorrow</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.quick, !edit.dueDate && styles.quickOn]}
                  onPress={() => setEdit((p) => ({ ...p, dueDate: '', reminderTime: '' }))}
                >
                  <Text style={[styles.quickText, !edit.dueDate && styles.quickTextOn]}>No date</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.quick} onPress={() => setPicker('editDate')}>
                  <Text style={styles.quickText}>
                    📅 {edit.dueDate && edit.dueDate !== todayKey && edit.dueDate !== addDays(todayKey, 1) ? (dueInfo(edit.dueDate) || {}).text : 'Pick'}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Reminder</Text>
              <View style={styles.quickRow}>
                <TouchableOpacity style={[styles.quick, !!edit.reminderTime && styles.quickOn]} onPress={() => setPicker('editTime')}>
                  <Text style={[styles.quickText, !!edit.reminderTime && styles.quickTextOn]}>
                    ⏰ {edit.reminderTime ? fmtTime12(edit.reminderTime) : 'Set a time'}
                  </Text>
                </TouchableOpacity>
                {edit.reminderTime ? (
                  <TouchableOpacity style={styles.quick} onPress={() => setEdit((p) => ({ ...p, reminderTime: '' }))}>
                    <Text style={styles.quickText}>✕ Remove</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <TouchableOpacity
                style={styles.priorityRow}
                onPress={() => setEdit((p) => ({ ...p, priority: !p.priority }))}
              >
                <Text style={[styles.star, edit.priority && { color: GOLD }, { marginRight: 10 }]}>
                  {edit.priority ? '★' : '☆'}
                </Text>
                <Text style={{ color: INK, fontSize: 14 }}>Mark as important (shows first)</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.saveBtn} onPress={saveEdit}>
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteBtn} onPress={deleteTask}>
                <Text style={styles.deleteBtnText}>Delete task</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditing(null)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>

        {picker === 'editDate' || picker === 'editTime' ? (
          <DateTimePicker
            value={pickerValue()}
            mode={picker === 'editDate' ? 'date' : 'time'}
            is24Hour={false}
            onChange={onPickerChange}
          />
        ) : null}
      </Modal>

      {picker === 'quickDate' || picker === 'quickTime' ? (
        <DateTimePicker
          value={pickerValue()}
          mode={picker === 'quickDate' ? 'date' : 'time'}
          is24Hour={false}
          onChange={onPickerChange}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // --- v2 layout ---
  hero: {
    backgroundColor: CARD,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: BORDER,
  },
  heroProgress: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  heroCount: { color: DIM, fontSize: 13, fontWeight: '800', marginLeft: 12 },
  addRow: { flexDirection: 'row', alignItems: 'center' },
  chipScroll: { flexGrow: 0, flexShrink: 0, marginHorizontal: -16, marginTop: 12, marginBottom: 6 },
  chipRow: { paddingHorizontal: 16 },
  chipBtn: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: CARD,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  chipOn: { backgroundColor: GOLD, borderColor: GOLD },
  chipText: { color: INK, fontSize: 13, fontWeight: '700' },
  chipTextOn: { color: '#0a1503', fontWeight: '800' },

  sectionCount: { color: DIM, fontSize: 12, fontWeight: '800', marginRight: 10 },
  sectionLine: { flex: 1, height: 1, backgroundColor: BORDER },
  group: {
    backgroundColor: CARD,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
  },
  rowWrap: { paddingHorizontal: 14 },
  rowDivider: { borderTopWidth: 1, borderTopColor: BORDER },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  rowText: { color: INK, fontSize: 16, fontWeight: '600', lineHeight: 22 },
  rowTextDone: { color: DIM, textDecorationLine: 'line-through' },
  meta: { color: DIM, fontSize: 12, marginTop: 4 },
  starOn: { color: GOLD, fontSize: 18, marginLeft: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 12, paddingLeft: 38 },
  action: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginRight: 8,
    marginBottom: 6,
  },
  actionText: { color: INK, fontSize: 12, fontWeight: '700' },
  body: { padding: 16, paddingBottom: 120 },

  heroLate: { borderLeftColor: ROSE, backgroundColor: 'rgba(234,90,95,0.08)' },
  heroDate: { color: DIM, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  heroTitle: { color: INK, fontSize: 24, fontWeight: '800', marginTop: 6 },
  heroBar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  heroBarFill: { height: '100%', borderRadius: 4, backgroundColor: JADE_LIGHT },
  heroSub: { color: DIM, fontSize: 13, marginTop: 8 },

  addCard: {
    backgroundColor: CARD,
    borderRadius: 18,
    padding: 12,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: BORDER,
  },
  addInput: {
    flex: 1,
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: INK,
  },
  micBtn: { marginLeft: 8 },
  listeningText: { color: ROSE, fontSize: 12.5, fontWeight: '700', marginTop: 8, marginHorizontal: 16 },
  labelRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  addBtn: { backgroundColor: GOLD, borderRadius: 14, width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  addBtnText: { color: '#0a1503', fontSize: 24, fontWeight: '700', marginTop: -2 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  quick: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
    marginBottom: 6,
  },
  quickOn: { backgroundColor: GOLD, borderColor: GOLD },
  quickText: { color: INK, fontSize: 12, fontWeight: '700' },
  quickTextOn: { color: '#0a1503', fontWeight: '800' },

  section: { marginBottom: 18 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sectionBar: { width: 4, height: 18, borderRadius: 2, marginRight: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginRight: 8 },
  countPill: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 },
  countText: { fontSize: 12, fontWeight: '800' },
  doneArrow: { color: DIM, fontSize: 14, marginLeft: 'auto' },

  task: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: BORDER,
  },
  taskPriority: { borderColor: 'rgba(151,206,76,0.55)' },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDone: { backgroundColor: JADE_LIGHT, borderColor: JADE_LIGHT },
  checkMark: { color: '#0c2018', fontSize: 14, fontWeight: '900' },
  taskText: { color: INK, fontSize: 16, fontWeight: '600', lineHeight: 22 },
  taskTextDone: { color: DIM, textDecorationLine: 'line-through' },
  taskChips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  chip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, marginRight: 6, marginBottom: 2 },
  taskActions: { alignItems: 'center', marginLeft: 8 },
  star: { color: DIM, fontSize: 22 },
  snooze: { color: GOLD, fontSize: 11, fontWeight: '800', marginTop: 6 },

  empty: { alignItems: 'center', padding: 28 },
  emptyEmoji: { fontSize: 42, marginBottom: 8 },
  emptyTitle: { color: INK, fontSize: 18, fontWeight: '800', marginBottom: 6 },
  emptyText: { color: DIM, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  clearBtn: { alignItems: 'center', paddingVertical: 10 },
  clearBtnText: { color: ROSE, fontSize: 13, fontWeight: '700' },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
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
  sheetTitle: { fontSize: 22, fontWeight: '800', color: INK, marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '700', color: DIM, marginTop: 16, marginBottom: 6, letterSpacing: 0.5 },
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
  priorityRow: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  saveBtn: { backgroundColor: GOLD, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 22 },
  saveBtnText: { color: '#0a1503', fontSize: 16, fontWeight: '800' },
  deleteBtn: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  deleteBtnText: { color: ROSE, fontSize: 14, fontWeight: '700' },
  cancelBtn: { paddingVertical: 10, alignItems: 'center' },
  cancelBtnText: { color: DIM, fontSize: 14 },
});
