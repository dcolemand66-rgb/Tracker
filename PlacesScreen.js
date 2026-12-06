import React, { useState, useEffect } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  Modal,
  StyleSheet,
  Alert,
  Linking,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { WebView } from 'react-native-webview';
import YoutubePlayer from 'react-native-youtube-iframe';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickCompressedImage } from './imagePicker';
import { shared, GOLD, ROSE, INK, DIM, CARD, BORDER, INPUT_BG, JADE_LIGHT } from './theme';
import PinLocation from './PinLocation';
import DateCard from './DateCard';
import {
  HOURS_DAYS,
  toMinutes,
  minsTo24,
  fmt12,
  minsToDate,
  normalizeHours,
  daySpan,
  hasAnyHours,
  openStatus,
  composeLocal,
  parseSched,
  shortDate,
  formatPlaceDateTime,
  relativeDay,
  quickSchedule,
  getYouTubeId,
  isDirectVideoUrl,
  isFacebookUrl,
  getVideoEmbed,
  canPlayInApp,
  VideoPlayer,
  Chip,
  matchesLocation,
  filterLabel,
} from './placeKit';
import { directionsUrl, distanceMiles, formatDistance, hasPin } from './geo';


const BG = '#070d0b';

function makeId() {
  return 'pl' + Date.now() + Math.random().toString(36).slice(2, 8);
}

function emptyDraft() {
  return {
    name: '',
    location: '',
    notes: '',
    cost: '',
    dateTime: '',
    videoUrl: '',
    image: null,
    visited: false,
    hours: null,
    lat: null,
    lng: null,
  };
}

export default function PlacesScreen({
  datingPlaces,
  setDatingPlaces,
  travelPlaces,
  setTravelPlaces,
  initialKind,
  myLocation,
  hideTitle,
  openId,
  onOpened,
  editId,
  locationFilter,
}) {
  const kind = initialKind || 'dating';
  const insets = useSafeAreaInsets();
  const { width: winWidth } = useWindowDimensions();
  const playerHeight = Math.round(winWidth * (9 / 16));
  const [detailId, setDetailId] = useState(null);
  const [hoursOpen, setHoursOpen] = useState(false);
  const [videoPlayerUrl, setVideoPlayerUrl] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(emptyDraft());
  const [timePick, setTimePick] = useState(null); // { dayKey, field } | { sched: true }
  const [showDatePick, setShowDatePick] = useState(false);

  const list = (kind === 'dating' ? datingPlaces : travelPlaces) || [];
  const setList = kind === 'dating' ? setDatingPlaces : setTravelPlaces;
  const detailPlace = list.find((p) => p.id === detailId);
  const emoji = kind === 'dating' ? '💕' : '✈️';
  const shown = list.filter((p) => matchesLocation('place', p, locationFilter));

  // Lets the combined Dating screen open a specific place straight to its detail.
  useEffect(() => {
    if (openId) {
      setDetailId(openId);
      if (onOpened) onOpened();
    }
  }, [openId, onOpened]);

  // The combined Dating screen can ask for a place's editor to open.
  useEffect(() => {
    if (editId) {
      const p = list.find((x) => x.id === editId);
      if (p) openEdit(p);
      if (onOpened) onOpened();
    }
  }, [editId]);

  useEffect(() => {
    setHoursOpen(false);
  }, [detailId]);

  function openAdd() {
    setEditingId(null);
    setDraft(emptyDraft());
    setModalOpen(true);
  }

  function openEdit(place) {
    setEditingId(place.id);
    setDraft({
      name: place.name || '',
      location: place.location || '',
      notes: place.notes || '',
      cost: place.cost || '',
      dateTime: place.dateTime || '',
      videoUrl: place.videoUrl || '',
      image: place.image || null,
      visited: !!place.visited,
      hours: place.hours || null,
      lat: typeof place.lat === 'number' ? place.lat : null,
      lng: typeof place.lng === 'number' ? place.lng : null,
    });
    setModalOpen(true);
  }

  async function pickImage() {
    const result = await pickCompressedImage();
    if (result.error === 'permission') {
      Alert.alert('Permission needed', 'Photo library access is required.');
      return;
    }
    if (result.uri) {
      setDraft((d) => ({ ...d, image: result.uri }));
    }
  }

  function savePlace() {
    if (!draft.name.trim()) {
      Alert.alert('Name required', 'Give this place a name first.');
      return;
    }
    const place = {
      id: editingId || makeId(),
      name: draft.name.trim(),
      location: draft.location.trim(),
      notes: draft.notes.trim(),
      cost: draft.cost.trim(),
      dateTime: draft.dateTime.trim(),
      videoUrl: draft.videoUrl.trim(),
      image: draft.image,
      visited: draft.visited,
      hours: normalizeHours(draft.hours),
      lat: typeof draft.lat === 'number' ? draft.lat : null,
      lng: typeof draft.lng === 'number' ? draft.lng : null,
    };
    if (editingId) {
      setList((prev) => prev.map((p) => (p.id === editingId ? place : p)));
    } else {
      setList((prev) => [...prev, place]);
    }
    setModalOpen(false);
  }

  function deletePlace() {
    Alert.alert('Delete place?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setList((prev) => prev.filter((p) => p.id !== editingId));
          setModalOpen(false);
          setDetailId(null);
        },
      },
    ]);
  }

  function toggleVisited(id) {
    setList((prev) => prev.map((p) => (p.id === id ? { ...p, visited: !p.visited } : p)));
  }

  // ---- hours editing ----
  function setDayField(dayKey, patch) {
    setDraft((prev) => {
      const cur = (prev.hours && prev.hours[dayKey]) || { open: '', close: '', closed: false };
      return { ...prev, hours: { ...(prev.hours || {}), [dayKey]: { ...cur, ...patch } } };
    });
  }

  function sameEveryDay() {
    const src = HOURS_DAYS.map((d) => draft.hours && draft.hours[d.key]).find(
      (day) => day && !day.closed && toMinutes(day.open) != null && toMinutes(day.close) != null
    );
    if (!src) {
      Alert.alert('Set one day first', 'Pick open and close times for any day, then tap this to copy them to every day.');
      return;
    }
    const all = {};
    HOURS_DAYS.forEach((d) => {
      all[d.key] = { open: src.open, close: src.close, closed: false };
    });
    setDraft((prev) => ({ ...prev, hours: all }));
  }

  function onTimeChange(e, d) {
    const target = timePick;
    setTimePick(null);
    if (!target || e.type === 'dismissed' || !d) return;
    const mins = d.getHours() * 60 + d.getMinutes();
    if (target.sched) {
      const base = parseSched(draft.dateTime) || new Date();
      setDraft((prev) => ({ ...prev, dateTime: composeLocal(base, mins) }));
    } else {
      setDayField(target.dayKey, { [target.field]: minsTo24(mins), closed: false });
    }
  }

  function onDateChange(e, d) {
    setShowDatePick(false);
    if (e.type === 'dismissed' || !d) return;
    const cur = parseSched(draft.dateTime);
    const mins = cur ? cur.getHours() * 60 + cur.getMinutes() : 19 * 60;
    setDraft((prev) => ({ ...prev, dateTime: composeLocal(d, mins) }));
  }

  // Value shown in the native time dialog when it opens.
  function timePickValue() {
    if (!timePick) return new Date();
    if (timePick.sched) return parseSched(draft.dateTime) || minsToDate(19 * 60);
    const day = draft.hours && draft.hours[timePick.dayKey];
    const m = day ? toMinutes(day[timePick.field]) : null;
    if (m != null) return minsToDate(m);
    return minsToDate(timePick.field === 'open' ? 9 * 60 : 21 * 60);
  }

  // ---------------------------------------------------------------------
  // List card
  // ---------------------------------------------------------------------
  function renderCard(p) {
    return (
      <DateCard
        key={p.id}
        kind="place"
        item={p}
        emoji={emoji}
        myLocation={myLocation}
        onEdit={openEdit}
        onToggleVisited={(x) => toggleVisited(x.id)}
      />
    );
  }

  // ---------------------------------------------------------------------
  // Detail screen
  // ---------------------------------------------------------------------
  function renderDetail() {
    if (!detailPlace) return null;
    const p = detailPlace;
    const status = openStatus(p);
    const hasVideo = canPlayInApp(p.videoUrl);
    const sched = parseSched(p.dateTime);
    const dist = myLocation && hasPin(p) ? formatDistance(distanceMiles(myLocation, p)) : '';
    const todayKey = HOURS_DAYS[new Date().getDay()].key;
    const canNavigate = hasPin(p) || !!p.location;
    return (
      <View style={[styles.detailScreen, { paddingTop: insets.top }]}>
        <ScrollView contentContainerStyle={{ paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
          <View style={styles.mediaWrap}>
            {hasVideo ? (
              <VideoPlayer
                key={p.videoUrl}
                url={p.videoUrl}
                autoplay={false}
                width={winWidth}
                height={playerHeight}
              />
            ) : p.image ? (
              <Image source={{ uri: p.image }} style={styles.media} />
            ) : (
              <LinearGradient colors={['#3a2530', '#1a1215']} style={[styles.media, styles.cardImgEmpty]}>
                <Text style={styles.heroEmoji}>{emoji}</Text>
              </LinearGradient>
            )}
            <TouchableOpacity style={[styles.roundBtn, { left: 14 }]} onPress={() => setDetailId(null)}>
              <Text style={styles.roundBtnText}>✕</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.roundBtn, { right: 14 }]} onPress={() => openEdit(p)}>
              <Text style={styles.roundBtnText}>✎</Text>
            </TouchableOpacity>
          </View>

          {p.videoUrl ? (
            <View style={styles.videoLinks}>
              {hasVideo ? (
                <TouchableOpacity onPress={() => setVideoPlayerUrl(p.videoUrl)}>
                  <Text style={styles.videoLink}>⛶ Full screen</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => Linking.openURL(p.videoUrl)}>
                <Text style={styles.videoLink}>
                  {hasVideo ? '↗ Open link' : '▶ Watch video (opens in browser)'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <View style={styles.detailBody}>
            <Text style={styles.detailTitle}>{p.name}</Text>

            <View style={styles.chipRow}>
              {status ? <Chip text={status.text} tone={status.open ? 'good' : 'bad'} /> : null}
              {p.visited ? <Chip text="✓ Visited" tone="good" /> : null}
              {p.cost ? <Chip text={'💵 ' + p.cost} tone="gold" /> : null}
              {dist ? <Chip text={'🧭 ' + dist + ' away'} /> : null}
            </View>

            <View style={styles.actionRow}>
              {canNavigate ? (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => Linking.openURL(directionsUrl(p, p.location))}
                >
                  <Text style={styles.primaryBtnText}>🧭 Directions</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.ghostBtn} onPress={() => toggleVisited(p.id)}>
                <Text style={styles.ghostBtnText}>{p.visited ? 'Mark not visited' : '✓ Mark visited'}</Text>
              </TouchableOpacity>
            </View>

            {sched ? (
              <View style={styles.card2}>
                <Text style={styles.card2Icon}>📅</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.card2Label}>Scheduled · {relativeDay(sched)}</Text>
                  <Text style={styles.card2Value}>{formatPlaceDateTime(p.dateTime)}</Text>
                </View>
              </View>
            ) : null}

            {p.location ? (
              <TouchableOpacity
                style={styles.card2}
                activeOpacity={0.8}
                onPress={() => Linking.openURL(directionsUrl(p, p.location))}
              >
                <Text style={styles.card2Icon}>📍</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.card2Label}>Address</Text>
                  <Text style={styles.card2Value}>{p.location}</Text>
                </View>
                <Text style={styles.card2Arrow}>↗</Text>
              </TouchableOpacity>
            ) : null}

            {hasAnyHours(p) ? (
              <View style={styles.card2Col}>
                <TouchableOpacity
                  style={styles.hoursHead}
                  activeOpacity={0.8}
                  onPress={() => setHoursOpen((v) => !v)}
                >
                  <Text style={styles.card2Icon}>🕒</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.card2Label}>Hours</Text>
                    {status ? (
                      <Text style={[styles.card2Value, { color: status.open ? JADE_LIGHT : ROSE }]}>
                        {status.text}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.card2Arrow}>{hoursOpen ? '▴' : '▾'}</Text>
                </TouchableOpacity>
                {hoursOpen
                  ? HOURS_DAYS.map((d) => {
                      const day = p.hours[d.key];
                      const sp = daySpan(day);
                      const text = day && day.closed ? 'Closed' : sp ? fmt12(sp.o) + ' – ' + fmt12(sp.c) : '—';
                      const isToday = d.key === todayKey;
                      return (
                        <View key={d.key} style={[styles.hoursRow, isToday && styles.hoursRowToday]}>
                          <Text style={[styles.hoursDay, isToday && { color: GOLD, fontWeight: '700' }]}>{d.label}</Text>
                          <Text style={[styles.hoursVal, isToday && { color: INK, fontWeight: '700' }]}>{text}</Text>
                        </View>
                      );
                    })
                  : null}
              </View>
            ) : null}

            {p.notes ? (
              <View style={styles.card2}>
                <Text style={styles.card2Icon}>📝</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.card2Label}>Notes</Text>
                  <Text style={styles.card2Value}>{p.notes}</Text>
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>
    );
  }

  // ---------------------------------------------------------------------
  // Editor
  // ---------------------------------------------------------------------
  const schedDate = parseSched(draft.dateTime);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.listBody} showsVerticalScrollIndicator={false}>
        {hideTitle ? null : (
          <Text style={shared.h1}>{kind === 'dating' ? 'Dating' : 'Traveling'}</Text>
        )}

        {list.length === 0 ? (
          <TouchableOpacity style={styles.empty} onPress={openAdd} activeOpacity={0.85}>
            <Text style={styles.emptyEmoji}>{emoji}</Text>
            <Text style={styles.emptyTitle}>No places yet</Text>
            <Text style={styles.emptyText}>
              {kind === 'dating'
                ? 'Add spots you want to check out. Tap to add your first one.'
                : 'Add places you want to visit abroad. Tap to add your first one.'}
            </Text>
          </TouchableOpacity>
        ) : shown.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nothing in {filterLabel(locationFilter)}</Text>
            <Text style={styles.emptyText}>Change the location filter to see your other places.</Text>
          </View>
        ) : (
          shown.map(renderCard)
        )}
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={openAdd}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* Detail */}
      <Modal
        visible={!!detailPlace}
        animationType="slide"
        onRequestClose={() => setDetailId(null)}
      >
        {renderDetail()}
      </Modal>

      {/* Add/Edit */}
      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.sheetTitle}>{editingId ? 'Edit Place' : 'Add Place'}</Text>

              {draft.image ? <Image source={{ uri: draft.image }} style={styles.editHero} /> : null}
              <TouchableOpacity style={styles.imgBtn} onPress={pickImage}>
                <Text style={styles.imgBtnText}>{draft.image ? 'Change Photo' : '📷 Add Photo'}</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={draft.name}
                onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))}
                placeholder="e.g. Rooftop Bar"
                placeholderTextColor="#7c7466"
              />

              <Text style={styles.label}>Location</Text>
              <TextInput
                style={styles.input}
                value={draft.location}
                onChangeText={(v) => setDraft((d) => ({ ...d, location: v }))}
                placeholder="Address or area"
                placeholderTextColor="#7c7466"
              />
              <PinLocation
                value={draft}
                address={draft.location}
                onChange={(p) =>
                  setDraft((d) => ({
                    ...d,
                    lat: p.lat,
                    lng: p.lng,
                    location: !d.location && p.foundAddress ? p.foundAddress : d.location,
                  }))
                }
              />

              <Text style={styles.label}>Typical cost (optional)</Text>
              <TextInput
                style={styles.input}
                value={draft.cost}
                onChangeText={(v) => setDraft((d) => ({ ...d, cost: v }))}
                placeholder="e.g. $60 for two"
                placeholderTextColor="#7c7466"
              />

              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
                value={draft.notes}
                onChangeText={(v) => setDraft((d) => ({ ...d, notes: v }))}
                placeholder="Notes"
                placeholderTextColor="#7c7466"
                multiline
              />

              <Text style={styles.label}>Video link (optional)</Text>
              <TextInput
                style={styles.input}
                value={draft.videoUrl}
                onChangeText={(v) => setDraft((d) => ({ ...d, videoUrl: v }))}
                placeholder="YouTube, Facebook, or direct link"
                placeholderTextColor="#7c7466"
                autoCapitalize="none"
                autoCorrect={false}
              />

              <Text style={styles.label}>When are you going? (optional)</Text>
              <View style={styles.quickRow}>
                {[
                  ['Tonight', 'tonight'],
                  ['Tomorrow', 'tomorrow'],
                  ['Saturday', 'saturday'],
                ].map(([label, key]) => (
                  <TouchableOpacity
                    key={key}
                    style={styles.quickChip}
                    onPress={() => setDraft((d) => ({ ...d, dateTime: quickSchedule(key) }))}
                  >
                    <Text style={styles.quickChipText}>{label} 7 PM</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.schedRow}>
                <TouchableOpacity style={styles.schedBtn} onPress={() => setShowDatePick(true)}>
                  <Text style={styles.schedBtnText}>📅 {schedDate ? shortDate(schedDate) : 'Pick a date'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.schedBtn} onPress={() => setTimePick({ sched: true })}>
                  <Text style={styles.schedBtnText}>
                    🕖 {schedDate ? fmt12(schedDate.getHours() * 60 + schedDate.getMinutes()) : 'Pick a time'}
                  </Text>
                </TouchableOpacity>
                {draft.dateTime ? (
                  <TouchableOpacity style={styles.clearBtn} onPress={() => setDraft((d) => ({ ...d, dateTime: '' }))}>
                    <Text style={styles.clearBtnText}>✕</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <TouchableOpacity
                style={styles.visitedRow}
                onPress={() => setDraft((d) => ({ ...d, visited: !d.visited }))}
              >
                <View style={[styles.checkbox, draft.visited && styles.checkboxDone]}>
                  {draft.visited ? <Text style={{ color: '#0a1503', fontSize: 13, fontWeight: '800' }}>✓</Text> : null}
                </View>
                <Text style={{ fontSize: 14, color: INK }}>Mark as visited</Text>
              </TouchableOpacity>

              <View style={styles.hoursTitleRow}>
                <Text style={[styles.label, { marginTop: 0, marginBottom: 0 }]}>Hours</Text>
                <TouchableOpacity onPress={sameEveryDay}>
                  <Text style={styles.sameLink}>Same every day</Text>
                </TouchableOpacity>
              </View>
              {HOURS_DAYS.map((d) => {
                const day = (draft.hours && draft.hours[d.key]) || { open: '', close: '', closed: false };
                const o = toMinutes(day.open);
                const c = toMinutes(day.close);
                return (
                  <View key={d.key} style={styles.hoursEditRow}>
                    <Text style={styles.hoursEditDay}>{d.label.slice(0, 3)}</Text>
                    <TouchableOpacity
                      style={[styles.timeBtn, day.closed && styles.timeBtnOff]}
                      disabled={day.closed}
                      onPress={() => setTimePick({ dayKey: d.key, field: 'open' })}
                    >
                      <Text style={[styles.timeBtnText, o == null && { color: DIM }]}>
                        {day.closed ? '—' : o != null ? fmt12(o) : 'Opens'}
                      </Text>
                    </TouchableOpacity>
                    <Text style={styles.hoursEditSep}>to</Text>
                    <TouchableOpacity
                      style={[styles.timeBtn, day.closed && styles.timeBtnOff]}
                      disabled={day.closed}
                      onPress={() => setTimePick({ dayKey: d.key, field: 'close' })}
                    >
                      <Text style={[styles.timeBtnText, c == null && { color: DIM }]}>
                        {day.closed ? '—' : c != null ? fmt12(c) : 'Closes'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.hoursClosedBtn}
                      onPress={() => setDayField(d.key, { closed: !day.closed })}
                    >
                      <View style={[styles.checkbox, { marginRight: 5 }, day.closed && styles.checkboxDone]}>
                        {day.closed ? <Text style={{ color: '#0a1503', fontSize: 11, fontWeight: '800' }}>✓</Text> : null}
                      </View>
                      <Text style={styles.hoursClosedLabel}>Closed</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
              <Text style={[shared.tagline, { marginTop: 6 }]}>
                Tap a time to pick it. Set one day, then tap "Same every day".
              </Text>

              <TouchableOpacity style={styles.saveBtn} onPress={savePlace}>
                <Text style={styles.saveBtnText}>{editingId ? 'Save Changes' : 'Add Place'}</Text>
              </TouchableOpacity>

              {editingId ? (
                <TouchableOpacity style={styles.deleteBtn} onPress={deletePlace}>
                  <Text style={styles.deleteBtnText}>Delete Place</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>

        {timePick ? (
          <DateTimePicker
            value={timePickValue()}
            mode="time"
            is24Hour={false}
            onChange={onTimeChange}
          />
        ) : null}
        {showDatePick ? (
          <DateTimePicker value={schedDate || new Date()} mode="date" onChange={onDateChange} />
        ) : null}
      </Modal>

      {/* Full-screen video */}
      <Modal
        visible={!!videoPlayerUrl}
        animationType="fade"
        onRequestClose={() => setVideoPlayerUrl(null)}
      >
        <View style={[styles.videoScreen, { paddingTop: insets.top }]}>
          <TouchableOpacity
            style={[styles.videoCloseBtn, { top: insets.top + 10 }]}
            onPress={() => setVideoPlayerUrl(null)}
          >
            <Text style={styles.videoCloseText}>✕</Text>
          </TouchableOpacity>
          {videoPlayerUrl ? (
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <VideoPlayer url={videoPlayerUrl} autoplay width={winWidth} height={playerHeight} />
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  listBody: { padding: 16, paddingBottom: 140 },

  // list cards
  card: {
    backgroundColor: CARD,
    borderRadius: 20,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: BORDER,
  },
  cardMedia: { height: 180, backgroundColor: '#000' },
  cardImg: { width: '100%', height: '100%' },
  cardImgEmpty: { alignItems: 'center', justifyContent: 'center' },
  cardEmoji: { fontSize: 54, opacity: 0.85 },
  cardShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 110 },
  cardTopRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  badgeGood: { backgroundColor: 'rgba(46,158,91,0.92)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeDark: { backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  cardTitleWrap: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  cardName: { color: '#fff', fontSize: 22, fontWeight: '800' },
  cardLoc: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 3 },
  cardFoot: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, paddingBottom: 4 },
  chip: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 8,
    marginBottom: 8,
  },
  chipText: { fontSize: 12, fontWeight: '700' },

  empty: {
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 20,
    padding: 32,
    borderWidth: 1,
    borderColor: BORDER,
    borderStyle: 'dashed',
  },
  emptyEmoji: { fontSize: 44, marginBottom: 10 },
  emptyTitle: { color: INK, fontSize: 18, fontWeight: '800', marginBottom: 6 },
  emptyText: { color: DIM, fontSize: 13, textAlign: 'center', lineHeight: 19 },

  fab: {
    position: 'absolute',
    right: 20,
    bottom: 90,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: GOLD,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  fabText: { color: '#0a1503', fontSize: 30, fontWeight: '500', marginTop: -2 },

  // detail
  detailScreen: { flex: 1, backgroundColor: BG },
  mediaWrap: { width: '100%', backgroundColor: '#000' },
  media: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
  heroEmoji: { fontSize: 72, opacity: 0.85 },
  thumbWrap: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  thumbShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
  playCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(151,206,76,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playGlyph: { color: '#0a1503', fontSize: 24, marginLeft: 4 },
  thumbNote: { position: 'absolute', bottom: 10, color: '#fff', fontSize: 12, fontWeight: '700' },
  roundBtn: {
    position: 'absolute',
    top: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    zIndex: 10,
  },
  roundBtnText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  videoLinks: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 10 },
  videoLink: { color: GOLD, fontSize: 13, fontWeight: '700' },
  detailBody: { padding: 18, paddingTop: 14 },
  detailTitle: { color: INK, fontSize: 28, fontWeight: '800', marginBottom: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 6, marginBottom: 16 },
  primaryBtn: {
    flex: 1,
    backgroundColor: GOLD,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#0a1503', fontSize: 15, fontWeight: '800' },
  ghostBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  ghostBtnText: { color: GOLD, fontSize: 14, fontWeight: '800' },
  card2: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  card2Col: {
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  card2Icon: { fontSize: 22, marginRight: 12 },
  card2Label: { color: DIM, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  card2Value: { color: INK, fontSize: 15, fontWeight: '600', marginTop: 3, lineHeight: 21 },
  card2Arrow: { color: GOLD, fontSize: 18, fontWeight: '800', marginLeft: 8 },
  hoursHead: { flexDirection: 'row', alignItems: 'center' },
  hoursRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 2,
  },
  hoursRowToday: { backgroundColor: 'rgba(151,206,76,0.12)' },
  hoursDay: { fontSize: 14, color: DIM },
  hoursVal: { fontSize: 14, color: INK },

  // editor
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: CARD,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 40,
    maxHeight: '92%',
    borderWidth: 1,
    borderColor: BORDER,
  },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: INK, marginBottom: 12 },
  editHero: { width: '100%', height: 170, borderRadius: 14, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: DIM, marginTop: 16, marginBottom: 6, letterSpacing: 0.5 },
  input: {
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: INK,
    borderWidth: 1,
    borderColor: BORDER,
  },
  imgBtn: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 4,
  },
  imgBtnText: { color: INK, fontSize: 14, fontWeight: '600' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  quickChip: {
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
    marginBottom: 8,
  },
  quickChipText: { color: GOLD, fontSize: 12, fontWeight: '800' },
  schedRow: { flexDirection: 'row', alignItems: 'center' },
  schedBtn: {
    flex: 1,
    backgroundColor: INPUT_BG,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingVertical: 13,
    alignItems: 'center',
    marginRight: 8,
  },
  schedBtnText: { color: INK, fontSize: 14, fontWeight: '700' },
  clearBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  clearBtnText: { color: DIM, fontSize: 18 },
  visitedRow: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: GOLD,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxDone: { backgroundColor: GOLD },
  hoursTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 10 },
  sameLink: { color: GOLD, fontSize: 13, fontWeight: '800' },
  hoursEditRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  hoursEditDay: { width: 36, fontSize: 12, color: DIM, fontWeight: '700' },
  timeBtn: {
    flex: 1,
    backgroundColor: INPUT_BG,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    paddingVertical: 10,
    alignItems: 'center',
  },
  timeBtnOff: { opacity: 0.35 },
  timeBtnText: { color: INK, fontSize: 13, fontWeight: '700' },
  hoursEditSep: { marginHorizontal: 6, color: DIM, fontSize: 12 },
  hoursClosedBtn: { flexDirection: 'row', alignItems: 'center', marginLeft: 10 },
  hoursClosedLabel: { fontSize: 11, color: DIM },
  saveBtn: {
    backgroundColor: GOLD,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 22,
  },
  saveBtnText: { color: '#0a1503', fontSize: 16, fontWeight: '800' },
  deleteBtn: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  deleteBtnText: { color: ROSE, fontSize: 14, fontWeight: '700' },
  cancelBtn: { paddingVertical: 10, alignItems: 'center', marginTop: 2 },
  cancelBtnText: { color: DIM, fontSize: 14 },

  videoScreen: { flex: 1, backgroundColor: '#000' },
  videoCloseBtn: {
    position: 'absolute',
    top: 40,
    right: 16,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
  videoCloseText: { color: '#fff', fontSize: 20, fontWeight: '700' },
});
