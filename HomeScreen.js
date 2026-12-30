import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, View, Text, TextInput, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { GOLD, ROSE, INK, DIM, CARD, BORDER, INPUT_BG } from './theme';
import { dateKey, addDays, daysBetween, fmtTime12 } from './taskUtils';
import { cancelTodoNotification } from './notifications';
import {
  isGameCategory,
  isMovieCategory,
  isEpisodicCategory,
  isMangaCategory,
  catColor,
  catLabel,
} from './trackerMath';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const KIND_COLORS = { tasks: GOLD, anime: '#c98bbd', games: '#6db8f2', movies: '#e7b45e', other: '#8aa699' };
const KIND_LABELS = { tasks: 'Tasks', anime: 'Anime & shows', games: 'Games', movies: 'Movies', other: 'Other' };
const KIND_ORDER = ['tasks', 'anime', 'games', 'movies', 'other'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function longLabel(key) {
  return parseKey(key).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}
function shortLabel(key) {
  return parseKey(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function whenText(diff) {
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1) return `In ${diff} days`;
  return `${-diff} days ago`;
}

function kindOf(categories, cat) {
  if (isGameCategory(categories, cat)) return 'games';
  if (isMovieCategory(categories, cat)) return 'movies';
  if (isEpisodicCategory(categories, cat) && !isMangaCategory(categories, cat)) return 'anime';
  return 'other';
}

const TYPE_RANK = { task: 0, episode: 1, release: 2 };
function sortEvents(a, b) {
  if (a.type !== b.type) return TYPE_RANK[a.type] - TYPE_RANK[b.type];
  if (a.type === 'task') {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (a.time || '99').localeCompare(b.time || '99');
  }
  return a.title.localeCompare(b.title);
}

// Everything that has a date, keyed by day: task due dates, a release day
// for games/movies/anime premieres, and (for airing anime) one entry per
// weekly episode, counted from the "Started airing" date.
function buildEvents({ todoItems, trackerItems, categories, startKey, endKey }) {
  const map = {};
  const push = (key, ev) => {
    if (key < startKey || key > endKey) return;
    (map[key] = map[key] || []).push(ev);
  };

  (todoItems || []).forEach((t) => {
    if (t.dueDate && DATE_RE.test(t.dueDate)) {
      push(t.dueDate, {
        id: 't' + t.id,
        type: 'task',
        kind: 'tasks',
        title: t.text,
        task: t,
        done: !!t.done,
        time: t.reminderTime || '',
        date: t.dueDate,
      });
    }
  });

  (trackerItems || []).forEach((it) => {
    if (it.archived) return;
    const kind = kindOf(categories, it.category);
    const color = catColor(categories, it.category);
    const comingSoon = it.status === 'coming_soon';

    if (it.releaseDate && DATE_RE.test(it.releaseDate)) {
      push(it.releaseDate, {
        id: 'r' + it.id,
        type: 'release',
        kind,
        title: it.title,
        item: it,
        color,
        comingSoon,
        date: it.releaseDate,
      });
    }

    const total = Number(it.epTotal) || 0;
    if (kind === 'anime' && !comingSoon && it.airDate && DATE_RE.test(it.airDate) && total > 0) {
      const diff = daysBetween(it.airDate, startKey);
      const first = diff > 0 ? Math.ceil(diff / 7) + 1 : 1;
      const watchedTo = Number(it.epCurrent) || 0;
      for (let n = first; n <= total; n++) {
        const key = addDays(it.airDate, (n - 1) * 7);
        if (key > endKey) break;
        push(key, {
          id: 'e' + it.id + '_' + n,
          type: 'episode',
          kind,
          title: it.title,
          item: it,
          color,
          ep: n,
          total,
          finale: n === total,
          watched: n <= watchedTo,
          date: key,
        });
      }
    }
  });

  Object.keys(map).forEach((k) => map[k].sort(sortEvents));
  return map;
}

function CountPill({ diff, done }) {
  if (done) return null;
  const today = diff === 0;
  return (
    <View style={[styles.cdPill, today && styles.cdPillToday, diff < 0 && styles.cdPillPast]}>
      <Text style={[styles.cdText, today && { color: '#0a1503' }, diff < 0 && { color: DIM }]}>{whenText(diff)}</Text>
    </View>
  );
}

function Thumb({ item, color }) {
  return (
    <View style={[styles.thumbFrame, { borderColor: color }]}>
      {item.image ? (
        <Image source={{ uri: item.image }} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: color, alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{(item.title || '?').charAt(0).toUpperCase()}</Text>
        </View>
      )}
    </View>
  );
}

function EventRow({ ev, todayKey, categories, onToggleTask, onMarkEp, onOpenItem, onOpenTasks }) {
  const diff = daysBetween(todayKey, ev.date);

  if (ev.type === 'task') {
    return (
      <View style={styles.evRow}>
        <TouchableOpacity onPress={() => onToggleTask(ev.task)} hitSlop={10} style={[styles.check, ev.done && styles.checkOn]}>
          {ev.done ? <Text style={styles.checkMark}>✓</Text> : null}
        </TouchableOpacity>
        <TouchableOpacity style={{ flex: 1 }} onPress={onOpenTasks} activeOpacity={0.7}>
          <Text style={[styles.evTitle, ev.done && styles.evDone]} numberOfLines={2}>
            {ev.task.priority ? '★ ' : ''}
            {ev.title}
          </Text>
          <Text style={styles.evSub}>
            Task{ev.time ? `  ·  ⏰ ${fmtTime12(ev.time)}` : ''}
          </Text>
        </TouchableOpacity>
        {!ev.done && diff < 0 ? <CountPill diff={diff} /> : null}
      </View>
    );
  }

  const label = catLabel(categories, ev.item.category);
  const isEp = ev.type === 'episode';
  const canMark = isEp && diff <= 0 && !ev.watched;
  const canUnmark = isEp && ev.watched && (Number(ev.item.epCurrent) || 0) === ev.ep;

  return (
    <View style={styles.evRow}>
      <TouchableOpacity onPress={() => onOpenItem(ev.item)} activeOpacity={0.8}>
        <Thumb item={ev.item} color={ev.color} />
      </TouchableOpacity>
      <TouchableOpacity style={{ flex: 1, marginLeft: 10 }} onPress={() => onOpenItem(ev.item)} activeOpacity={0.7}>
        <Text style={styles.evTitle} numberOfLines={2}>
          {ev.title}
        </Text>
        <Text style={styles.evSub} numberOfLines={1}>
          <Text style={{ color: ev.color }}>{label}</Text>
          {isEp ? `  ·  Episode ${ev.ep} of ${ev.total}${ev.finale ? '  ·  FINALE' : ''}` : ev.comingSoon ? '  ·  Release day' : '  ·  Released'}
        </Text>
      </TouchableOpacity>
      {canMark ? (
        <TouchableOpacity style={[styles.markBtn, { borderColor: ev.color }]} onPress={() => onMarkEp(ev.item, ev.ep)} hitSlop={6}>
          <Text style={[styles.markText, { color: ev.color }]}>✓ Ep {ev.ep}</Text>
        </TouchableOpacity>
      ) : canUnmark ? (
        <TouchableOpacity style={styles.watchedBtn} onPress={() => onMarkEp(ev.item, ev.ep - 1)} hitSlop={6}>
          <Text style={styles.watchedText}>✓ Watched</Text>
        </TouchableOpacity>
      ) : isEp && ev.watched ? (
        <Text style={styles.watchedText}>✓</Text>
      ) : (
        <CountPill diff={diff} />
      )}
    </View>
  );
}

function DayBlock({ dayKey, events, todayKey, selected, onSelect, showWhenEmpty, ...rowProps }) {
  if (events.length === 0 && !showWhenEmpty) return null;
  const diff = daysBetween(todayKey, dayKey);
  return (
    <View style={[styles.day, selected && styles.daySelected]}>
      <TouchableOpacity style={styles.dayHead} onPress={() => onSelect(dayKey)} activeOpacity={0.7}>
        <Text style={[styles.dayTitle, diff === 0 && { color: GOLD }]}>
          {diff === 0 ? 'Today  ·  ' : diff === 1 ? 'Tomorrow  ·  ' : ''}
          {longLabel(dayKey)}
        </Text>
        <Text style={styles.dayCount}>{events.length ? events.length : ''}</Text>
      </TouchableOpacity>
      {events.length === 0 ? (
        <Text style={styles.empty}>Nothing planned</Text>
      ) : (
        events.map((ev) => <EventRow key={ev.id} ev={ev} todayKey={todayKey} {...rowProps} />)
      )}
    </View>
  );
}

// List now lives in the top chip row (Calendar / Tasks / List); this switch
// only picks between the two calendar layouts.
const VIEWS = [
  { key: 'month', label: 'Month' },
  { key: 'week', label: 'Week' },
];

export default function HomeScreen({ todoItems, setTodoItems, trackerItems, setTrackerItems, categories, prefs, onOpenTrackerItem, onOpenTasks, listMode }) {
  const todayKey = dateKey();
  const [cursor, setCursor] = useState(() => {
    const t = new Date();
    return { y: t.getFullYear(), m: t.getMonth() };
  });
  const [selected, setSelected] = useState(todayKey);
  const [viewPref, setView] = useState((prefs && prefs.homeView) || 'month');
  const view = listMode ? 'agenda' : viewPref === 'week' ? 'week' : 'month';
  const [kinds, setKinds] = useState({ ...((prefs && prefs.homeKinds) || {}) });
  const [draft, setDraft] = useState('');
  const swipe = useRef({ x: 0, y: 0 });

  // ---- the month grid ----
  const first = new Date(cursor.y, cursor.m, 1);
  const offset = first.getDay();
  const dim = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const weeks = Math.ceil((offset + dim) / 7);
  const gridStart = dateKey(new Date(cursor.y, cursor.m, 1 - offset));
  const gridEnd = dateKey(new Date(cursor.y, cursor.m, 1 - offset + weeks * 7 - 1));

  const startKey = [gridStart, addDays(selected, -8), addDays(todayKey, -8)].sort()[0];
  const endKey = [gridEnd, addDays(selected, 14), addDays(todayKey, 120)].sort().slice(-1)[0];

  const eventMap = useMemo(
    () => buildEvents({ todoItems, trackerItems, categories, startKey, endKey }),
    [todoItems, trackerItems, categories, startKey, endKey]
  );

  const eventsOn = (key) => (eventMap[key] || []).filter((e) => kinds[e.kind]);

  // ---- actions ----
  function toggleTask(t) {
    const nowDone = !t.done;
    if (nowDone) cancelTodoNotification(t);
    setTodoItems((prev) => (prev || []).map((x) => (x.id === t.id ? { ...x, done: nowDone, doneAt: nowDone ? Date.now() : null } : x)));
  }

  function markEp(item, n) {
    setTrackerItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, epCurrent: Math.max(0, Math.min(Number(it.epTotal) || n, n)) } : it)));
  }

  function addTask() {
    const text = draft.trim();
    if (!text) return;
    setTodoItems((prev) => [
      ...(prev || []),
      {
        id: 'td' + Date.now() + Math.random().toString(36).slice(2, 8),
        text,
        dueDate: selected,
        reminderTime: '',
        notes: '',
        done: false,
        priority: false,
        addedAt: Date.now(),
        reminderNotificationId: null,
      },
    ]);
    setDraft('');
  }

  function jumpTo(key) {
    setSelected(key);
    const d = parseKey(key);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  }

  function shiftMonth(delta) {
    setCursor((c) => {
      const d = new Date(c.y, c.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  function shiftSelected(days) {
    jumpTo(addDays(selected, days));
  }

  function goToday() {
    jumpTo(todayKey);
  }

  const rowProps = {
    categories,
    onToggleTask: toggleTask,
    onMarkEp: markEp,
    onOpenItem: onOpenTrackerItem,
    onOpenTasks,
  };

  // ---- next-up countdown strip ----
  const overdueCount = (todoItems || []).filter((t) => !t.done && t.dueDate && t.dueDate < todayKey).length;
  const upcoming = [];
  Object.keys(eventMap)
    .filter((k) => k >= todayKey)
    .sort()
    .forEach((k) => {
      eventsOnKey(k).forEach((e) => {
        if (e.type === 'task' && e.done) return;
        if (e.type === 'episode' && e.watched) return;
        upcoming.push(e);
      });
    });
  function eventsOnKey(k) {
    return eventsOn(k);
  }
  const nextUp = upcoming.slice(0, 14);

  // ---- month stats ----
  let nTasks = 0;
  let nEps = 0;
  let nRel = 0;
  for (let i = 1; i <= dim; i++) {
    const key = dateKey(new Date(cursor.y, cursor.m, i));
    eventsOn(key).forEach((e) => {
      if (e.type === 'task') nTasks++;
      else if (e.type === 'episode') nEps++;
      else nRel++;
    });
  }

  // ---- view bodies ----
  function renderMonth() {
    const rows = [];
    for (let w = 0; w < weeks; w++) {
      const cells = [];
      for (let d = 0; d < 7; d++) {
        const dayDate = new Date(cursor.y, cursor.m, 1 - offset + w * 7 + d);
        const key = dateKey(dayDate);
        const inMonth = dayDate.getMonth() === cursor.m;
        const evs = eventsOn(key);
        const isToday = key === todayKey;
        const isSel = key === selected;
        cells.push(
          <TouchableOpacity
            key={key}
            style={[styles.cell, isSel && styles.cellSel, isToday && !isSel && styles.cellToday]}
            onPress={() => setSelected(key)}
            activeOpacity={0.7}
          >
            <Text style={[styles.cellNum, !inMonth && { color: '#4b5d54' }, isToday && { color: GOLD }, isSel && { color: '#0a1503' }]}>
              {dayDate.getDate()}
            </Text>
            <View style={styles.dots}>
              {evs.slice(0, 4).map((e) => (
                <View key={e.id} style={[styles.dot, { backgroundColor: isSel ? '#0a1503' : KIND_COLORS[e.kind], opacity: e.type === 'task' && e.done ? 0.35 : 1 }]} />
              ))}
              {evs.length > 4 ? <Text style={[styles.more, isSel && { color: '#0a1503' }]}>+</Text> : null}
            </View>
          </TouchableOpacity>
        );
      }
      rows.push(
        <View key={w} style={styles.gridRow}>
          {cells}
        </View>
      );
    }
    return (
      <>
        <View style={styles.monthNav}>
          <TouchableOpacity onPress={() => shiftMonth(-1)} style={styles.navBtn} hitSlop={8}>
            <Text style={styles.navArrow}>‹</Text>
          </TouchableOpacity>
          <TouchableOpacity style={{ flex: 1 }} onPress={goToday} activeOpacity={0.7}>
            <Text style={styles.monthTitle}>
              {MONTHS[cursor.m]} {cursor.y}
            </Text>
            <Text style={styles.monthStats}>
              {nTasks} task{nTasks === 1 ? '' : 's'}  ·  {nEps} episode{nEps === 1 ? '' : 's'}  ·  {nRel} release{nRel === 1 ? '' : 's'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => shiftMonth(1)} style={styles.navBtn} hitSlop={8}>
            <Text style={styles.navArrow}>›</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.dowRow}>
          {DOW.map((d, i) => (
            <Text key={i} style={styles.dow}>
              {d}
            </Text>
          ))}
        </View>
        <View
          onTouchStart={(e) => {
            swipe.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
          }}
          onTouchEnd={(e) => {
            const dx = e.nativeEvent.pageX - swipe.current.x;
            const dy = e.nativeEvent.pageY - swipe.current.y;
            if (Math.abs(dx) > 70 && Math.abs(dy) < 45) shiftMonth(dx < 0 ? 1 : -1);
          }}
        >
          {rows}
        </View>
        <Text style={styles.swipeHint}>Swipe the grid to change month · tap the title to jump to today</Text>
        <DayBlock dayKey={selected} events={eventsOn(selected)} todayKey={todayKey} selected onSelect={setSelected} showWhenEmpty {...rowProps} />
      </>
    );
  }

  function renderWeek() {
    const weekStart = addDays(selected, -parseKey(selected).getDay());
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(weekStart, i));
    return (
      <>
        <View style={styles.monthNav}>
          <TouchableOpacity onPress={() => shiftSelected(-7)} style={styles.navBtn} hitSlop={8}>
            <Text style={styles.navArrow}>‹</Text>
          </TouchableOpacity>
          <TouchableOpacity style={{ flex: 1 }} onPress={goToday} activeOpacity={0.7}>
            <Text style={styles.monthTitle}>
              {shortLabel(days[0])} – {shortLabel(days[6])}
            </Text>
            <Text style={styles.monthStats}>Tap a day to add a task to it</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => shiftSelected(7)} style={styles.navBtn} hitSlop={8}>
            <Text style={styles.navArrow}>›</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.weekStrip}>
          {days.map((k) => {
            const d = parseKey(k);
            const n = eventsOn(k).length;
            const isSel = k === selected;
            const isToday = k === todayKey;
            return (
              <TouchableOpacity
                key={k}
                style={[styles.weekTile, isToday && styles.weekTileToday, isSel && styles.weekTileSel]}
                onPress={() => setSelected(k)}
                activeOpacity={0.8}
              >
                <Text style={[styles.weekTileDow, isSel && { color: '#0a1503' }]}>{DOW[d.getDay()]}</Text>
                <Text style={[styles.weekTileNum, isToday && !isSel && { color: GOLD }, isSel && { color: '#0a1503' }]}>{d.getDate()}</Text>
                <View style={[styles.weekTileDot, { opacity: n ? 1 : 0.15 }, isSel && { backgroundColor: '#0a1503' }]} />
              </TouchableOpacity>
            );
          })}
        </View>
        {days.map((k) => (
          <DayBlock key={k} dayKey={k} events={eventsOn(k)} todayKey={todayKey} selected={k === selected} onSelect={setSelected} showWhenEmpty {...rowProps} />
        ))}
      </>
    );
  }

  function renderAgenda() {
    const keys = [];
    for (let i = 0; i < 45; i++) keys.push(addDays(todayKey, i));
    const overdue = (todoItems || [])
      .filter((t) => !t.done && t.dueDate && t.dueDate < todayKey && kinds.tasks)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const any = keys.some((k) => eventsOn(k).length > 0) || overdue.length > 0;
    return (
      <>
        <View style={styles.monthNav}>
          <View style={{ flex: 1 }}>
            <Text style={styles.monthTitle}>Next 45 days</Text>
            <Text style={styles.monthStats}>Everything coming up, in order</Text>
          </View>
        </View>
        {overdue.length > 0 ? (
          <View style={[styles.day, { borderColor: ROSE }]}>
            <View style={styles.dayHead}>
              <Text style={[styles.dayTitle, { color: ROSE }]}>Overdue</Text>
              <Text style={styles.dayCount}>{overdue.length}</Text>
            </View>
            {overdue.map((t) => (
              <EventRow
                key={t.id}
                ev={{ id: 'o' + t.id, type: 'task', kind: 'tasks', title: t.text, task: t, done: false, time: t.reminderTime || '', date: t.dueDate }}
                todayKey={todayKey}
                {...rowProps}
              />
            ))}
          </View>
        ) : null}
        {keys.map((k) => (
          <DayBlock key={k} dayKey={k} events={eventsOn(k)} todayKey={todayKey} selected={k === selected} onSelect={setSelected} {...rowProps} />
        ))}
        {!any ? <Text style={[styles.empty, { textAlign: 'center', marginTop: 20 }]}>Nothing coming up with the filters you have on.</Text> : null}
      </>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {/* Countdown strip */}
      {nextUp.length > 0 || overdueCount > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={{ marginBottom: 12, marginHorizontal: -16 }}>
          {overdueCount > 0 && kinds.tasks ? (
            <TouchableOpacity style={[styles.cd, { borderColor: ROSE }]} onPress={onOpenTasks} activeOpacity={0.8}>
              <Text style={[styles.cdBig, { color: ROSE }]}>{overdueCount}</Text>
              <Text style={styles.cdUnit}>overdue</Text>
              <Text style={styles.cdTitle} numberOfLines={2}>
                Tasks past their date
              </Text>
            </TouchableOpacity>
          ) : null}
          {nextUp.map((e) => {
            const diff = daysBetween(todayKey, e.date);
            const big = diff === 0 ? 'Today' : String(diff);
            const unit = diff === 0 ? '' : diff === 1 ? 'day' : 'days';
            return (
              <TouchableOpacity key={e.id} style={[styles.cd, { borderTopColor: KIND_COLORS[e.kind] }]} onPress={() => jumpTo(e.date)} activeOpacity={0.8}>
                <Text style={[styles.cdBig, diff === 0 && { color: GOLD, fontSize: 22 }]}>{big}</Text>
                {unit ? <Text style={styles.cdUnit}>{unit}</Text> : <Text style={styles.cdUnit}> </Text>}
                <Text style={styles.cdTitle} numberOfLines={2}>
                  {e.title}
                </Text>
                <Text style={[styles.cdKind, { color: KIND_COLORS[e.kind] }]} numberOfLines={1}>
                  {e.type === 'episode' ? `Ep ${e.ep}${e.finale ? ' · finale' : ''}` : e.type === 'task' ? 'Task' : 'Release'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}

      {/* View switch + filters */}
      <View style={styles.toolbar}>
        {listMode ? (
          <Text style={styles.toolbarTitle}>Upcoming</Text>
        ) : (
          <View style={[styles.segment, { flex: 1, marginBottom: 0 }]}>
            {VIEWS.map((v) => (
              <TouchableOpacity key={v.key} style={[styles.segBtn, view === v.key && styles.segBtnOn]} onPress={() => setView(v.key)}>
                <Text style={[styles.segText, view === v.key && styles.segTextOn]}>{v.label}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={[styles.segBtn, styles.segBtnToday]} onPress={goToday} activeOpacity={0.8}>
              <Text style={styles.todayBtnText}>Today</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow} style={{ marginBottom: 12, marginHorizontal: -16 }}>
        {KIND_ORDER.map((k) => {
          const on = !!kinds[k];
          return (
            <TouchableOpacity
              key={k}
              style={[styles.filterChip, on && { borderColor: KIND_COLORS[k], backgroundColor: KIND_COLORS[k] + '24' }]}
              onPress={() => setKinds((p) => ({ ...p, [k]: !p[k] }))}
              activeOpacity={0.8}
            >
              <View style={[styles.filterDot, { backgroundColor: on ? KIND_COLORS[k] : '#4b5d54' }]} />
              <Text style={[styles.filterText, on && { color: INK }]}>{KIND_LABELS[k]}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Quick add for the selected day */}
      <View style={styles.addCard}>
        <Text style={styles.addLabel}>QUICK ADD</Text>
        <View style={styles.addRow}>
        <TextInput
          style={styles.addInput}
          value={draft}
          onChangeText={setDraft}
          placeholder={`Add a task for ${selected === todayKey ? 'today' : shortLabel(selected)}…`}
          placeholderTextColor="#7c7466"
          onSubmitEditing={addTask}
          returnKeyType="done"
        />
        <TouchableOpacity style={[styles.addBtn, !draft.trim() && { opacity: 0.35 }]} onPress={addTask} disabled={!draft.trim()}>
          <Text style={styles.addBtnText}>＋</Text>
        </TouchableOpacity>
        </View>
      </View>

      {view === 'month' ? renderMonth() : view === 'week' ? renderWeek() : renderAgenda()}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  strip: { gap: 10, paddingHorizontal: 16 },
  cd: {
    width: 118,
    backgroundColor: CARD,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    borderTopWidth: 3,
    padding: 10,
  },
  cdBig: { color: INK, fontSize: 28, fontWeight: '900' },
  cdUnit: { color: DIM, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: -2 },
  cdTitle: { color: INK, fontSize: 13, fontWeight: '700', marginTop: 6, minHeight: 34 },
  cdKind: { fontSize: 11, fontWeight: '800', marginTop: 4 },
  segment: {
    flexDirection: 'row',
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
    marginBottom: 10,
  },
  segBtn: { flex: 1, paddingVertical: 9, alignItems: 'center' },
  segBtnOn: { backgroundColor: GOLD },
  segText: { color: DIM, fontSize: 14, fontWeight: '800' },
  segTextOn: { color: '#0a1503' },
  filterRow: { gap: 8, paddingHorizontal: 16 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: INPUT_BG,
  },
  filterDot: { width: 8, height: 8, borderRadius: 4, marginRight: 7 },
  filterText: { color: DIM, fontSize: 12.5, fontWeight: '800' },
  addCard: { backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, padding: 12, marginBottom: 22 },
  addLabel: { color: DIM, fontSize: 10.5, fontWeight: '900', letterSpacing: 1, marginBottom: 8 },
  addRow: { flexDirection: 'row' },
  toolbar: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  toolbarTitle: { flex: 1, color: INK, fontSize: 18, fontWeight: '900' },
  segBtnToday: { borderLeftWidth: 1, borderLeftColor: BORDER },
  todayBtnText: { color: GOLD, fontSize: 14, fontWeight: '800' },
  weekStrip: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  weekTile: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER },
  weekTileToday: { borderColor: GOLD, borderWidth: 1.5 },
  weekTileSel: { backgroundColor: GOLD, borderColor: GOLD },
  weekTileDow: { color: DIM, fontSize: 11, fontWeight: '800' },
  weekTileNum: { color: INK, fontSize: 18, fontWeight: '900', marginTop: 2 },
  weekTileDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: GOLD, marginTop: 5 },
  addInput: {
    flex: 1,
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: INK,
  },
  addBtn: { backgroundColor: GOLD, borderRadius: 12, width: 46, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  addBtnText: { color: '#0a1503', fontSize: 22, fontWeight: '700', marginTop: -2 },
  monthNav: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, alignItems: 'center', justifyContent: 'center' },
  navArrow: { color: INK, fontSize: 24, fontWeight: '700', marginTop: -3 },
  monthTitle: { color: INK, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  monthStats: { color: DIM, fontSize: 12, fontWeight: '600', textAlign: 'center', marginTop: 2 },
  dowRow: { flexDirection: 'row', marginBottom: 4 },
  dow: { flex: 1, textAlign: 'center', color: DIM, fontSize: 12, fontWeight: '800' },
  gridRow: { flexDirection: 'row' },
  cell: { flex: 1, height: 54, margin: 1.5, borderRadius: 10, alignItems: 'center', paddingTop: 6, backgroundColor: 'rgba(255,255,255,0.03)' },
  cellSel: { backgroundColor: GOLD },
  cellToday: { borderWidth: 1.5, borderColor: GOLD },
  cellNum: { color: INK, fontSize: 14, fontWeight: '800' },
  dots: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', marginTop: 5, paddingHorizontal: 3, gap: 3 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  more: { color: DIM, fontSize: 10, fontWeight: '900', marginTop: -2 },
  swipeHint: { color: '#5d7268', fontSize: 11, textAlign: 'center', marginTop: 6, marginBottom: 14 },
  day: { backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, padding: 12, marginBottom: 10 },
  daySelected: { borderColor: GOLD, borderWidth: 1.5, backgroundColor: 'rgba(160,210,70,0.07)' },
  dayHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  dayTitle: { flex: 1, color: INK, fontSize: 14.5, fontWeight: '800' },
  dayCount: { color: DIM, fontSize: 13, fontWeight: '800' },
  empty: { color: DIM, fontSize: 13, marginTop: 4 },
  evRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: DIM, marginRight: 12, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: GOLD, borderColor: GOLD },
  checkMark: { color: '#0a1503', fontSize: 14, fontWeight: '900', marginTop: -1 },
  evTitle: { color: INK, fontSize: 15, fontWeight: '700' },
  evDone: { color: DIM, textDecorationLine: 'line-through' },
  evSub: { color: DIM, fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  thumbFrame: { width: 38, height: 54, borderRadius: 7, borderWidth: 2, overflow: 'hidden', backgroundColor: '#0b1411' },
  thumb: { width: 34, height: 50 },
  cdPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, borderWidth: 1, borderColor: BORDER, backgroundColor: INPUT_BG, marginLeft: 8 },
  cdPillToday: { backgroundColor: GOLD, borderColor: GOLD },
  cdPillPast: { opacity: 0.8 },
  cdText: { color: GOLD, fontSize: 12, fontWeight: '800' },
  markBtn: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 6, marginLeft: 8 },
  markText: { fontSize: 12.5, fontWeight: '800' },
  watchedBtn: { marginLeft: 8, paddingHorizontal: 6, paddingVertical: 6 },
  watchedText: { color: '#4fb894', fontSize: 12.5, fontWeight: '800', marginLeft: 8 },
});
