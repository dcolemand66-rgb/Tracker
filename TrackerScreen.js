import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  Animated,
  PanResponder,
  Pressable,
} from 'react-native';
import { pickCompressedImage } from './imagePicker';
import { LinearGradient } from 'expo-linear-gradient';
import { shared, GOLD, ROSE, INK, DIM, CARD, BORDER } from './theme';
import { TRACKER_THEME } from './pageThemes';
import PageHeader from './PageHeader';
import TrackerRow from './TrackerRow';
import TrackerSimpleRow from './TrackerSimpleRow';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  isEpisodicCategory,
  isMangaCategory,
  isGameCategory,
  isMovieCategory,
  catLabel,
  catColor,
  appendProgressLog,
  estimateCompletion,
  EPISODIC_LABELS,
  MANGA_LABELS,
  GAME_LABELS,
  MOVIE_LABELS,
} from './trackerMath';

function getYouTubeId(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace('www.', '');
    if (host === 'youtu.be') return u.pathname.slice(1);
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') return u.searchParams.get('v');
      if (u.pathname.startsWith('/embed/')) return u.pathname.split('/')[2];
      if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/')[2];
    }
  } catch (e) {}
  return null;
}

function formatReleaseDate(val) {
  if (!val) return '';
  const d = new Date(val + 'T00:00:00');
  if (isNaN(d.getTime())) return val;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function makeId(prefix) {
  return prefix + Date.now() + Math.random().toString(36).slice(2, 8);
}

const CAT_COLORS = [
  '#b8705c',
  '#3f8f82',
  '#9a5c8f',
  '#4a7ba6',
  '#bc9440',
  '#5b7b8b',
  '#7b6ca6',
  '#6b8e5a',
];

export default function TrackerScreen({ items, setItems, categories, setCategories, initialFilter }) {
  // Multi-select: an empty list means "everything". Picking Anime + Manga
  // shows them as ONE merged list instead of two separate sections.
  // 'coming_soon' is allowed in the list too, as a status rather than a category.
  const [activeFilters, setActiveFilters] = useState([]);
  const [hasAppliedDefault, setHasAppliedDefault] = useState(false);
  const [activeSub, setActiveSub] = useState('all'); // 'all' | 'coming_soon' | 'in_progress'
  // 'priority' = closest to done first (the old Priority tab, now built in)
  // Starts on Recent - Priority ranking is something you switch on, not the default.
  const [sortMode, setSortMode] = useState('recent'); // 'priority' | 'recent' | 'az'
  // 'simple' (flat text list - the default) or 'detailed' (poster rows with
  // a drag bar). Remembered between launches.
  const [viewMode, setViewMode] = useState('simple');
  useEffect(() => {
    AsyncStorage.getItem('tracker_view_mode')
      .then((v) => {
        if (v === 'simple' || v === 'detailed') setViewMode(v);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (initialFilter && initialFilter !== 'all') {
      setActiveFilters([initialFilter]);
      setHasAppliedDefault(true);
      return;
    }
    // Only auto-default once, and only once categories have actually
    // loaded — a one-time initializer would lock in "all" forever if it
    // ran before categories were populated.
    if (!hasAppliedDefault && categories.length > 0) {
      const anime =
        categories.find((c) => c.id === 'anime') ||
        categories.find((c) => c.label.toLowerCase().includes('anime'));
      if (anime) setActiveFilters([anime.id]);
      setHasAppliedDefault(true);
    }
  }, [initialFilter, categories, hasAppliedDefault]);

  function toggleFilter(id) {
    setActiveFilters((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setActiveSub('all');
  }

  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState({ categories: [], sub: 'all', sort: 'recent', view: 'simple' });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(emptyDraft());
  const [epModalId, setEpModalId] = useState(null);
  const [epModalMode, setEpModalMode] = useState('anime'); // 'anime' | 'manga' (linked manga)
  useEffect(() => {
    setEpModalMode('anime');
  }, [epModalId]);
  const [showReleaseDatePicker, setShowReleaseDatePicker] = useState(false);
  const [showAirDatePicker, setShowAirDatePicker] = useState(false);

  function emptyDraft() {
    return {
      title: '',
      category: categories[0]?.id || '',
      notes: '',
      status: '',
      releaseDate: '',
      releaseDateUnknown: false,
      mediaUrl: '',
      epCurrent: '',
      epTotal: '',
      linkedMangaId: '',
      airDate: '',
      gamePercent: '',
      progressLabel: '',
      progressCurrent: '',
      progressTotal: '',
      wantToBuy: false,
      watched: false,
      image: null,
    };
  }

  function openAdd() {
    setEditingId(null);
    setDraft(emptyDraft());
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditingId(item.id);
    setDraft({
      title: item.title || '',
      category: item.category || categories[0]?.id || '',
      notes: item.notes || '',
      status: item.status || '',
      releaseDate: item.releaseDate || '',
      releaseDateUnknown: !!item.releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(item.releaseDate),
      mediaUrl: item.mediaUrl || '',
      epCurrent: item.epCurrent ? String(item.epCurrent) : '',
      epTotal: item.epTotal ? String(item.epTotal) : '',
      linkedMangaId: item.linkedMangaId || '',
      airDate: item.airDate || '',
      gamePercent: item.gamePercent ? String(item.gamePercent) : '',
      progressLabel: item.progressLabel || '',
      progressCurrent: item.progressCurrent ? String(item.progressCurrent) : '',
      progressTotal: item.progressTotal ? String(item.progressTotal) : '',
      wantToBuy: !!item.wantToBuy,
      watched: !!item.watched,
      image: item.image || null,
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

  function saveItem() {
    if (!draft.title.trim()) {
      Alert.alert('Title required', 'Give this a title first.');
      return;
    }
    const isManga = isMangaCategory(categories, draft.category);
    const progressCurrent = Number(draft.progressCurrent) || 0;
    const progressTotal = Number(draft.progressTotal) || 0;
    // If trophy/mission progress is filled in, that's the source of
    // truth for the percentage - it overrides whatever's in the manual
    // % field, since typing 47/94 trophies is more precise than eyeballing
    // "50%". Games without clean counts just keep using the manual field.
    const calculatedPercent =
      progressTotal > 0 ? Math.round((progressCurrent / progressTotal) * 100) : null;

    const item = {
      id: editingId || makeId('i'),
      title: draft.title.trim(),
      category: draft.category,
      notes: draft.notes.trim(),
      status: isManga ? '' : draft.status,
      releaseDate: !isManga && draft.status === 'coming_soon' ? draft.releaseDate.trim() : '',
      mediaUrl: draft.mediaUrl.trim(),
      epCurrent: Number(draft.epCurrent) || 0,
      epTotal: Number(draft.epTotal) || 0,
      // Links an anime/TV title to an existing Manga entry (the row's Anime | Manga switch).
      linkedMangaId: isEpisodicCategory(categories, draft.category) && !isManga ? draft.linkedMangaId || '' : '',
      airDate: draft.airDate.trim(),
      watched: isMovieCategory(categories, draft.category) ? !!draft.watched : false,
      gamePercent:
        calculatedPercent != null
          ? Math.max(0, Math.min(100, calculatedPercent))
          : Math.max(0, Math.min(100, Number(draft.gamePercent) || 0)),
      progressLabel: draft.progressLabel.trim(),
      progressCurrent,
      progressTotal,
      wantToBuy: isGameCategory(categories, draft.category) ? !!draft.wantToBuy : false,
      image: draft.image,
      updatedAt: Date.now(),
    };
    if (editingId) {
      // Editing an existing item through this form is also a valid place
      // for progress to move forward (typing a new chapter/episode count
      // rather than using the quick +/- steppers) - log it here too, the
      // same way the steppers do, so the pace estimate doesn't only see
      // stepper taps.
      const prevItem = items.find((it) => it.id === editingId);
      let progressLog = prevItem ? prevItem.progressLog : undefined;
      if (prevItem) {
        if (isManga && item.progressCurrent > (Number(prevItem.progressCurrent) || 0)) {
          progressLog = appendProgressLog(prevItem, item.progressCurrent);
        } else if (isGameCategory(categories, draft.category) && item.gamePercent > (Number(prevItem.gamePercent) || 0)) {
          progressLog = appendProgressLog(prevItem, item.gamePercent);
        } else if (
          !isManga &&
          !isGameCategory(categories, draft.category) &&
          item.epCurrent > (Number(prevItem.epCurrent) || 0)
        ) {
          progressLog = appendProgressLog(prevItem, item.epCurrent);
        }
      }
      item.progressLog = progressLog;
      setItems((prev) => prev.map((it) => (it.id === editingId ? item : it)));
    } else {
      setItems((prev) => [...prev, item]);
    }
    setModalOpen(false);
  }

  function deleteItem() {
    Alert.alert('Delete this?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setItems((prev) => prev.filter((it) => it.id !== editingId));
          setModalOpen(false);
        },
      },
    ]);
  }

  // Manga / Anime / TV Series / Games are meant to be permanent categories
  // with guaranteed unique behavior (chapter tracking, episode tracking,
  // completion % tracking) the same way "Coming Soon" is always available
  // regardless of user data - not something that only works if the user
  // happens to have created a category with exactly the right id. On
  // load, seed any of these four that aren't already represented (by
  // fixed id OR by an existing category whose label already matches one
  // of the recognized names above) - this never duplicates a category
  // the user already made, it only fills in ones that are missing
  // entirely, so the type can never be silently lost again.
  useEffect(() => {
    const hasType = (fixedId, labelList) =>
      categories.some(
        (c) => c.id === fixedId || labelList.includes((c.label || '').trim().toLowerCase())
      );
    const missing = [];
    if (!hasType('manga', MANGA_LABELS)) {
      missing.push({ id: 'manga', label: 'Manga', color: CAT_COLORS[0] });
    }
    if (!hasType('anime', EPISODIC_LABELS)) {
      missing.push({ id: 'anime', label: 'Anime', color: CAT_COLORS[1] });
    }
    if (!hasType('tv_series', EPISODIC_LABELS)) {
      missing.push({ id: 'tv_series', label: 'TV Series', color: CAT_COLORS[2] });
    }
    if (!hasType('game', GAME_LABELS)) {
      missing.push({ id: 'game', label: 'Games', color: CAT_COLORS[3] });
    }
    if (!hasType('movie', MOVIE_LABELS)) {
      missing.push({ id: 'movie', label: 'Movies', color: CAT_COLORS[4] });
    }
    if (missing.length > 0) {
      setCategories((prev) => [...prev, ...missing]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On load, auto-clear "Coming Soon" for anything whose release date
  // has already passed — matches the web app's checkComingSoonReleases().
  useEffect(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const anyChanged = items.some(
      (i) =>
        i.status === 'coming_soon' &&
        i.releaseDate &&
        /^\d{4}-\d{2}-\d{2}$/.test(i.releaseDate) &&
        i.releaseDate <= todayStr
    );
    if (anyChanged) {
      setItems((prev) =>
        prev.map((i) =>
          i.status === 'coming_soon' &&
          i.releaseDate &&
          /^\d{4}-\d{2}-\d{2}$/.test(i.releaseDate) &&
          i.releaseDate <= todayStr
            ? { ...i, status: '' }
            : i
        )
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function promptItemCompletion(item) {
    setTimeout(() => {
      Alert.alert(
        'Nice!',
        `You finished "${item.title}"! Move it to your Finished list?`,
        [
          { text: 'Not yet', style: 'cancel' },
          {
            text: 'Move to Finished',
            onPress: () => archiveItem(item),
          },
        ]
      );
    }, 250);
  }

  // Finished items get their own location instead of staying mixed into
  // the regular grid or getting deleted outright - archived here just
  // means "out of Tracker, over in Finished", with completedAt as the
  // record of when that happened.
  function archiveItem(item) {
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, archived: true, completedAt: Date.now() } : it))
    );
  }

  function adjustEpisode(item, delta) {
    const wasComplete =
      item.epTotal > 0 && (Number(item.epCurrent) || 0) >= item.epTotal;
    let next = (Number(item.epCurrent) || 0) + delta;
    if (next < 0) next = 0;
    if (item.epTotal > 0 && next > item.epTotal) next = item.epTotal;
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id
          ? { ...it, epCurrent: next, progressLog: delta > 0 ? appendProgressLog(it, next) : it.progressLog }
          : it
      )
    );
    if (!wasComplete && item.epTotal > 0 && next >= item.epTotal) {
      promptItemCompletion({ ...item, epCurrent: next });
    }
  }

  function toggleWatched(item) {
    const next = !item.watched;
    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, watched: next } : it)));
    if (next) promptItemCompletion({ ...item, watched: next });
  }

  function adjustGamePercent(item, delta) {
    const wasComplete = (Number(item.gamePercent) || 0) >= 100;
    let next = (Number(item.gamePercent) || 0) + delta;
    next = Math.max(0, Math.min(100, next));
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id
          ? { ...it, gamePercent: next, progressLog: delta > 0 ? appendProgressLog(it, next) : it.progressLog }
          : it
      )
    );
    if (!wasComplete && next >= 100) {
      promptItemCompletion({ ...item, gamePercent: next });
    }
  }

  // ---- Fast path used by the row's -1/+1 buttons -------------------------
  // The row already shows the new number instantly; these just save it.
  // They take the absolute new value (not a delta), so several quick taps
  // in a row can never be lost to a stale copy of the item.
  const itemsRef = useRef(items);
  itemsRef.current = items;

  function setEpisodeValue(item, next) {
    const cur = itemsRef.current.find((i) => i.id === item.id) || item;
    const wasComplete = cur.epTotal > 0 && (Number(cur.epCurrent) || 0) >= cur.epTotal;
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id
          ? {
              ...it,
              epCurrent: next,
              progressLog: next > (Number(it.epCurrent) || 0) ? appendProgressLog(it, next) : it.progressLog,
            }
          : it
      )
    );
    if (!wasComplete && cur.epTotal > 0 && next >= cur.epTotal) {
      promptItemCompletion({ ...cur, epCurrent: next });
    }
  }

  function setGameValue(item, next) {
    const cur = itemsRef.current.find((i) => i.id === item.id) || item;
    const wasComplete = (Number(cur.gamePercent) || 0) >= 100;
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id
          ? {
              ...it,
              gamePercent: next,
              progressLog: next > (Number(it.gamePercent) || 0) ? appendProgressLog(it, next) : it.progressLog,
            }
          : it
      )
    );
    if (!wasComplete && next >= 100) promptItemCompletion({ ...cur, gamePercent: next });
  }

  // Stable function identities (they always call the latest version), so
  // rows wrapped in React.memo aren't re-rendered by every tap elsewhere.
  const latest = useRef({});
  latest.current = {
    openEdit,
    setEpModalId,
    setEpisodeValue,
    setGameValue,
    toggleWatched,
    archiveItem,
  };
  const hEdit = useCallback((item) => latest.current.openEdit(item), []);
  const hManage = useCallback((item) => latest.current.setEpModalId(item.id), []);
  const hSetEp = useCallback((item, v) => latest.current.setEpisodeValue(item, v), []);
  const hSetGame = useCallback((item, v) => latest.current.setGameValue(item, v), []);
  const hWatched = useCallback((item) => latest.current.toggleWatched(item), []);
  const hArchive = useCallback((item) => latest.current.archiveItem(item), []);

  // ---- Pop-out add: tap + and a bubble per category fans out ----
  const [dialOpen, setDialOpen] = useState(false);
  const dialAnim = useRef(new Animated.Value(0)).current;
  function openDial() {
    setDialOpen(true);
    dialAnim.setValue(0);
    Animated.spring(dialAnim, { toValue: 1, friction: 7, tension: 110, useNativeDriver: true }).start();
  }
  function closeDial() {
    Animated.timing(dialAnim, { toValue: 0, duration: 140, useNativeDriver: true }).start(() => setDialOpen(false));
  }
  function openAddFor(catId) {
    setEditingId(null);
    setDraft({ ...emptyDraft(), category: catId || (categories[0] && categories[0].id) || '' });
    setModalOpen(true);
  }

  // ---- Swipe left/right to move between categories ----
  // Pages are: All, then each category in order. Swiping only applies
  // when exactly one category (or All) is selected - a combined view has
  // no "next page".
  const slideX = useRef(new Animated.Value(0)).current;
  const pageIds = [null, ...categories.map((c) => c.id)];
  const pageIdx =
    activeFilters.length === 0 ? 0 : activeFilters.length === 1 ? pageIds.indexOf(activeFilters[0]) : -1;
  const swipeState = useRef({});
  swipeState.current = { pageIdx, pageIds };
  function goPage(id) {
    setActiveFilters(id ? [id] : []);
    setActiveSub('all');
  }
  latest.current.goPage = goPage;
  const swipePan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (e, g) =>
        swipeState.current.pageIdx >= 0 && Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderMove: (e, g) => slideX.setValue(g.dx * 0.45),
      onPanResponderRelease: (e, g) => {
        const { pageIdx: idx, pageIds: ids } = swipeState.current;
        const dir = g.dx < -70 ? 1 : g.dx > 70 ? -1 : 0;
        const next = idx + dir;
        if (dir === 0 || next < 0 || next >= ids.length) {
          Animated.spring(slideX, { toValue: 0, friction: 8, useNativeDriver: true }).start();
          return;
        }
        Animated.timing(slideX, { toValue: -dir * 110, duration: 90, useNativeDriver: true }).start(() => {
          latest.current.goPage(ids[next]);
          slideX.setValue(dir * 110);
          Animated.spring(slideX, { toValue: 0, friction: 8, tension: 120, useNativeDriver: true }).start();
        });
      },
      onPanResponderTerminate: () => Animated.spring(slideX, { toValue: 0, friction: 8, useNativeDriver: true }).start(),
    })
  ).current;

  const [, setRerankTick] = useState(0);
  const orderCache = useRef({ key: '', ids: [] });

  const counts = {};
  items.forEach((i) => {
    if (i.archived) return;
    counts[i.category] = (counts[i.category] || 0) + 1;
  });
  const comingSoonCount = items.filter((i) => i.status === 'coming_soon' && !i.archived).length;

  const comingSoonOnly = activeFilters.includes('coming_soon');
  const catFilters = activeFilters.filter((f) => f !== 'coming_soon');

  let filtered = items.filter((i) => {
    if (i.archived) return false; // Finished items live on their own tab, not the main list.
    if (catFilters.length > 0 && !catFilters.includes(i.category)) return false;
    if (comingSoonOnly && i.status !== 'coming_soon') return false;
    if (activeSub === 'coming_soon' && i.status !== 'coming_soon') return false;
    if (activeSub === 'in_progress') {
      const isGame = isGameCategory(categories, i.category);
      if (isGame) {
        if (!(i.gamePercent > 0 && i.gamePercent < 100)) return false;
      } else {
        if (!(i.epTotal > 0 && i.epCurrent > 0 && i.epCurrent < i.epTotal)) return false;
      }
    }
    return true;
  });
  if (search.trim()) {
    const t = search.trim().toLowerCase();
    filtered = filtered.filter((i) => (i.title || '').toLowerCase().includes(t));
  }

  // Attach each item's completion estimate once, so sorting and the row's
  // priority badge read from the same number.
  // A manga entry linked to an anime is merged INTO that anime's row (via
  // its Anime | Manga switch), so it doesn't also show up as its own row -
  // but only while that anime is itself on screen. Filter to Manga alone
  // and the manga entries appear as normal.
  const itemsById = new Map(items.map((i) => [i.id, i]));
  const mergedMangaIds = new Set(filtered.filter((a) => a.linkedMangaId).map((a) => a.linkedMangaId));
  filtered = filtered.filter((i) => !mergedMangaIds.has(i.id));

  let rows = filtered.map((item) => ({
    item,
    linked: item.linkedMangaId ? itemsById.get(item.linkedMangaId) || null : null,
    completion: estimateCompletion(item, categories),
  }));

  // Tier order for the priority sort - everything that can be ranked comes
  // first (fewest % left on top), then started-but-unmeasurable, then
  // not started / unwatched, and Coming Soon always last.
  function tier(r) {
    if (r.item.status === 'coming_soon') return 4;
    if (r.completion) return 0;
    const it = r.item;
    const started =
      (Number(it.epCurrent) || 0) > 0 || (Number(it.gamePercent) || 0) > 0;
    return started ? 1 : 2;
  }
  rows.sort((a, b) => {
    if (sortMode === 'az') {
      return (a.item.title || '').localeCompare(b.item.title || '');
    }
    const aCS = a.item.status === 'coming_soon' ? 1 : 0;
    const bCS = b.item.status === 'coming_soon' ? 1 : 0;
    if (aCS !== bCS) return aCS - bCS;
    if (sortMode === 'priority') {
      const ta = tier(a);
      const tb = tier(b);
      if (ta !== tb) return ta - tb;
      if (ta === 0 && a.completion.remainingPercent !== b.completion.remainingPercent) {
        return a.completion.remainingPercent - b.completion.remainingPercent;
      }
    }
    return (b.item.updatedAt || 0) - (a.item.updatedAt || 0);
  });

  // Keep the list where it is while you're ticking progress. The sort
  // above is re-run only when something that changes WHICH titles are
  // shown or HOW they're sorted changes (filters, sort mode, search, an
  // item added/removed/finished) - not on every +1, which used to make
  // rows jump around under your thumb. A "Re-rank" button appears when
  // the live order has drifted from what's on screen.
  const orderKey = [
    catFilters.join(','),
    comingSoonOnly ? 'cs' : '',
    activeSub,
    sortMode,
    search.trim().toLowerCase(),
    rows.map((r) => r.item.id).sort().join(','),
  ].join('|');
  if (orderCache.current.key !== orderKey) {
    orderCache.current = { key: orderKey, ids: rows.map((r) => r.item.id) };
  }
  const rowById = new Map(rows.map((r) => [r.item.id, r]));
  const shownRows = orderCache.current.ids.map((id) => rowById.get(id)).filter(Boolean);
  const orderStale = rows.map((r) => r.item.id).join(',') !== orderCache.current.ids.join(',');
  function rerank() {
    orderCache.current = { key: '', ids: [] };
    setRerankTick((t) => t + 1);
  }

  const epItem = items.find((i) => i.id === epModalId);
  // The card's settings sheet can flip between the title and its linked
  // manga, so the manga button lives here too (not just on the row).
  const epLinked = epItem && epItem.linkedMangaId ? items.find((i) => i.id === epItem.linkedMangaId) || null : null;
  const epCanManga =
    !!epItem && isEpisodicCategory(categories, epItem.category) && !isMangaCategory(categories, epItem.category);
  const epMangaMode = epCanManga && !!epLinked && epModalMode === 'manga';
  const epTarget = epMangaMode ? epLinked : epItem;
  const activeFilterLabel =
    activeFilters.length === 0
      ? 'All'
      : activeFilters
          .map((f) => (f === 'coming_soon' ? 'Coming Soon' : catLabel(categories, f)))
          .join(' + ');

  function openFilterSheet() {
    setFilterDraft({ categories: activeFilters, sub: activeSub, sort: sortMode, view: viewMode });
    setFilterSheetOpen(true);
  }

  function applyFilters() {
    setActiveFilters(filterDraft.categories);
    setActiveSub(filterDraft.sub);
    setSortMode(filterDraft.sort);
    setViewMode(filterDraft.view);
    AsyncStorage.setItem('tracker_view_mode', filterDraft.view).catch(() => {});
    setFilterSheetOpen(false);
  }

  function toggleDraftCategory(id) {
    setFilterDraft((d) => ({
      ...d,
      categories: d.categories.includes(id) ? d.categories.filter((x) => x !== id) : [...d.categories, id],
      sub: 'all',
    }));
  }

  const filterSubOptions = (() => {
    const opts = [{ id: 'all', label: 'All' }, { id: 'coming_soon', label: 'Coming Soon' }];
    const pool = filterDraft.categories.filter((c) => c !== 'coming_soon');
    const ids = pool.length > 0 ? pool : categories.map((c) => c.id);
    const anyTrackable = ids.some(
      (id) =>
        isEpisodicCategory(categories, id) ||
        isMangaCategory(categories, id) ||
        isGameCategory(categories, id)
    );
    if (anyTrackable) opts.push({ id: 'in_progress', label: 'In Progress' });
    return opts;
  })();

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={shared.container}>
        <View style={styles.headerSection}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <PageHeader theme={TRACKER_THEME} title="Tracker" />
              <Text style={shared.tagline}>
                {activeFilterLabel} · {shownRows.length} title{shownRows.length === 1 ? '' : 's'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => setSearchOpen((s) => !s)}
            >
              <Text style={styles.iconBtnText}>🔍</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={openFilterSheet}>
              <Text style={styles.iconBtnText}>⚙️</Text>
            </TouchableOpacity>
          </View>

        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.quickFilterScroll}
          contentContainerStyle={styles.quickFilterRow}
        >
          <TouchableOpacity
            style={[styles.quickChip, activeFilters.length === 0 && styles.quickChipSel]}
            onPress={() => {
              setActiveFilters([]);
              setActiveSub('all');
            }}
          >
            <Text style={[styles.quickChipText, activeFilters.length === 0 && styles.quickChipTextSel]}>
              All {items.filter((i) => !i.archived).length}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.quickChip, comingSoonOnly && styles.quickChipSel]}
            onPress={() => toggleFilter('coming_soon')}
          >
            <Text style={[styles.quickChipText, comingSoonOnly && styles.quickChipTextSel]}>
              📅 Coming Soon {comingSoonCount}
            </Text>
          </TouchableOpacity>
          {categories.map((c) => {
            const sel = activeFilters.includes(c.id);
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.quickChip, sel && { backgroundColor: c.color, borderColor: c.color }]}
                onPress={() => toggleFilter(c.id)}
              >
                <Text style={[styles.quickChipText, sel && styles.quickChipTextSel]}>
                  {c.label} {counts[c.id] || 0}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.sortRow}>
          <Text style={styles.sortLabel}>Sort</Text>
          {[
            { id: 'priority', label: 'Priority' },
            { id: 'recent', label: 'Recent' },
            { id: 'az', label: 'A–Z' },
          ].map((o) => (
            <TouchableOpacity
              key={o.id}
              style={[styles.sortChip, sortMode === o.id && styles.sortChipSel]}
              onPress={() => setSortMode(o.id)}
            >
              <Text style={[styles.sortChipText, sortMode === o.id && styles.sortChipTextSel]}>
                {o.label}
              </Text>
            </TouchableOpacity>
          ))}
          {orderStale ? (
            <TouchableOpacity style={[styles.sortChip, styles.rerankChip]} onPress={rerank}>
              <Text style={[styles.sortChipText, { color: '#1a1f27' }]}>↻ Re-rank</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {pageIdx >= 0 && pageIds.length > 1 ? (
          <View style={styles.pageDots}>
            {pageIds.map((id, i) => (
              <View key={String(id)} style={[styles.pageDot, i === pageIdx && styles.pageDotOn]} />
            ))}
            <Text style={styles.pageHint}>swipe to change category</Text>
          </View>
        ) : null}

        {searchOpen ? (
          <TextInput
            style={[shared.searchInput, { marginBottom: 16 }]}
            placeholder="Search titles..."
            placeholderTextColor="#9aa5b1"
            value={search}
            onChangeText={setSearch}
            autoFocus
          />
        ) : null}

        {shownRows.length === 0 ? (
          <Animated.View {...swipePan.panHandlers} style={[shared.block, { minHeight: 220, transform: [{ translateX: slideX }] }]}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: INK, marginBottom: 4 }}>
              Nothing here yet
            </Text>
            <Text style={shared.tagline}>
              Tap + to log something you're watching, playing, or reading.
            </Text>
          </Animated.View>
        ) : (
          <Animated.View
            {...swipePan.panHandlers}
            style={[viewMode === 'simple' ? styles.listSimple : styles.list, { transform: [{ translateX: slideX }] }]}
          >
            {(() => {
              let rankCounter = 0;
              const Row = viewMode === 'simple' ? TrackerSimpleRow : TrackerRow;
              return shownRows.map(({ item, linked, completion }) => {
                // Rank numbers count down the list as shown, in priority
                // mode, for items with a real completion estimate.
                const rank = sortMode === 'priority' && completion && item.status !== 'coming_soon' ? ++rankCounter : null;
                return (
                  <Row
                    key={item.id}
                    item={item}
                    linked={linked}
                    color={catColor(categories, item.category)}
                    label={catLabel(categories, item.category)}
                    rank={rank}
                    completion={completion}
                    isGame={isGameCategory(categories, item.category)}
                    isManga={isMangaCategory(categories, item.category)}
                    isEpisodic={isEpisodicCategory(categories, item.category)}
                    isMovie={isMovieCategory(categories, item.category)}
                    onEdit={hEdit}
                    onManageProgress={hManage}
                    onSetEpisode={hSetEp}
                    onSetGame={hSetGame}
                    onToggleWatched={hWatched}
                    onArchive={hArchive}
                  />
                );
              });
            })()}
          </Animated.View>
        )}
      </ScrollView>

      {dialOpen ? (
        <>
          <Pressable style={styles.dialBackdrop} onPress={closeDial} />
          {categories.map((c, i) => {
            const start = Math.min(0.5, i * 0.07);
            const ty = dialAnim.interpolate({ inputRange: [start, 1], outputRange: [26, 0], extrapolate: 'clamp' });
            const op = dialAnim.interpolate({ inputRange: [start, Math.min(1, start + 0.4)], outputRange: [0, 1], extrapolate: 'clamp' });
            return (
              <Animated.View
                key={c.id}
                style={[styles.dialItem, { bottom: 92 + i * 58, opacity: op, transform: [{ translateY: ty }] }]}
              >
                <TouchableOpacity
                  style={styles.dialRow}
                  activeOpacity={0.85}
                  onPress={() => {
                    closeDial();
                    openAddFor(c.id);
                  }}
                >
                  <View style={styles.dialLabel}>
                    <Text style={styles.dialLabelText}>{c.label}</Text>
                  </View>
                  <View style={[styles.dialBubble, { backgroundColor: c.color }]}>
                    <Text style={styles.dialBubbleText}>{(c.label || '?').charAt(0).toUpperCase()}</Text>
                  </View>
                </TouchableOpacity>
              </Animated.View>
            );
          })}
        </>
      ) : null}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: TRACKER_THEME.accent, shadowColor: TRACKER_THEME.accent }]}
        onPress={() => (dialOpen ? closeDial() : openDial())}
        activeOpacity={0.85}
      >
        <Animated.Text
          style={[
            styles.fabText,
            { transform: [{ rotate: dialAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '135deg'] }) }] },
          ]}
        >
          +
        </Animated.Text>
      </TouchableOpacity>

      {/* Episode / Chapter / Game % quick counter */}
      <Modal
        visible={!!epItem}
        animationType="slide"
        transparent
        onRequestClose={() => setEpModalId(null)}
      >
        {epItem ? (
          <View style={styles.modalOverlay}>
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>{epMangaMode ? epLinked.title : epItem.title}</Text>
              {epCanManga ? (
                epLinked ? (
                  <View style={styles.modeRow}>
                    <TouchableOpacity
                      style={[styles.modeBtn, !epMangaMode && { backgroundColor: catColor(categories, epItem.category) }]}
                      onPress={() => setEpModalMode('anime')}
                    >
                      <Text style={[styles.modeBtnText, !epMangaMode && styles.modeBtnTextOn]}>Anime</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modeBtn, epMangaMode && { backgroundColor: '#d98a4e' }]}
                      onPress={() => setEpModalMode('manga')}
                    >
                      <Text style={[styles.modeBtnText, epMangaMode && styles.modeBtnTextOn]}>Manga</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.linkMangaBtn}
                    onPress={() => {
                      const it = epItem;
                      setEpModalId(null);
                      openEdit(it);
                    }}
                  >
                    <Text style={styles.linkMangaText}>🔗  Link a manga to this title</Text>
                  </TouchableOpacity>
                )
              ) : null}
              {isGameCategory(categories, epItem.category) ? (
                <>
                  <Text style={styles.counterBig}>{epItem.gamePercent || 0}%</Text>
                  {epItem.progressTotal > 0 ? (
                    <Text style={{ color: '#9aa5b1', fontSize: 13, textAlign: 'center', marginBottom: 8 }}>
                      {epItem.progressCurrent || 0}/{epItem.progressTotal} {epItem.progressLabel || 'Progress'}
                    </Text>
                  ) : null}
                  <View style={styles.counterRow}>
                    <TouchableOpacity
                      style={styles.counterBtn}
                      onPress={() => adjustGamePercent(epItem, -5)}
                    >
                      <Text style={styles.counterBtnText}>−5</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.counterBtn}
                      onPress={() => adjustGamePercent(epItem, -1)}
                    >
                      <Text style={styles.counterBtnText}>−1</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.counterBtn}
                      onPress={() => adjustGamePercent(epItem, 1)}
                    >
                      <Text style={styles.counterBtnText}>+1</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.counterBtn}
                      onPress={() => adjustGamePercent(epItem, 5)}
                    >
                      <Text style={styles.counterBtnText}>+5</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <Text style={[styles.counterBig, epMangaMode && { color: '#d98a4e' }]}>{epTarget.epCurrent || 0}</Text>
                  <Text style={{ textAlign: 'center', color: DIM, marginBottom: 16 }}>
                    {(() => {
                      const unitWord =
                        epMangaMode || isMangaCategory(categories, epItem.category) ? 'chapters' : 'episodes';
                      return epTarget.epTotal > 0 ? `of ${epTarget.epTotal} ${unitWord}` : unitWord;
                    })()}
                  </Text>
                  <View style={styles.counterRow}>
                    <TouchableOpacity
                      style={styles.counterBtn}
                      onPress={() => adjustEpisode(epTarget, -1)}
                    >
                      <Text style={styles.counterBtnText}>−1</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.counterBtn}
                      onPress={() => adjustEpisode(epTarget, 1)}
                    >
                      <Text style={styles.counterBtnText}>+1</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setEpModalId(null)}
              >
                <Text style={styles.cancelBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View />
        )}
      </Modal>

      {/* Filter sheet (replaces the old always-visible category tab row) */}
      <Modal
        visible={filterSheetOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <ScrollView>
              <Text style={styles.sheetTitle}>Filter</Text>

              <Text style={styles.label}>Categories (pick several to combine them)</Text>
              <View style={styles.catRow}>
                {categories.map((c) => {
                  const sel = filterDraft.categories.includes(c.id);
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.catChip, sel && { backgroundColor: c.color }]}
                      onPress={() => toggleDraftCategory(c.id)}
                    >
                      <Text style={[styles.catChipText, sel && styles.catChipTextSel]}>
                        {c.label} {counts[c.id] || 0}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity onPress={() => setFilterDraft((d) => ({ ...d, categories: [], sub: 'all' }))}>
                <Text style={{ color: DIM, fontSize: 12, marginBottom: 4 }}>Clear — show everything</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Status</Text>
              <View style={styles.catRow}>
                {filterSubOptions.map((o) => (
                  <TouchableOpacity
                    key={o.id}
                    style={[styles.catChip, filterDraft.sub === o.id && styles.chipSel]}
                    onPress={() => setFilterDraft((d) => ({ ...d, sub: o.id }))}
                  >
                    <Text
                      style={[
                        styles.catChipText,
                        filterDraft.sub === o.id && styles.catChipTextSel,
                      ]}
                    >
                      {o.id === 'coming_soon' ? `${o.label} ${comingSoonCount}` : o.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>List view</Text>
              <View style={styles.catRow}>
                {[
                  { id: 'simple', label: 'Simple (clean text list)' },
                  { id: 'detailed', label: 'Detailed (posters + drag bar)' },
                ].map((o) => (
                  <TouchableOpacity
                    key={o.id}
                    style={[styles.catChip, filterDraft.view === o.id && styles.chipSel]}
                    onPress={() => setFilterDraft((d) => ({ ...d, view: o.id }))}
                  >
                    <Text style={[styles.catChipText, filterDraft.view === o.id && styles.catChipTextSel]}>
                      {o.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Sort by</Text>
              <View style={styles.catRow}>
                {[
                  { id: 'priority', label: 'Priority (closest to done)' },
                  { id: 'recent', label: 'Recently updated' },
                  { id: 'az', label: 'A–Z' },
                ].map((o) => (
                  <TouchableOpacity
                    key={o.id}
                    style={[styles.catChip, filterDraft.sort === o.id && styles.chipSel]}
                    onPress={() => setFilterDraft((d) => ({ ...d, sort: o.id }))}
                  >
                    <Text style={[styles.catChipText, filterDraft.sort === o.id && styles.catChipTextSel]}>
                      {o.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.saveBtn} onPress={applyFilters}>
                <Text style={styles.saveBtnText}>Apply</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setFilterSheetOpen(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add/Edit modal */}
      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>
                {editingId ? 'Edit' : 'Add'}
              </Text>

              {draft.image ? (
                <Image source={{ uri: draft.image }} style={styles.imgPreview} />
              ) : null}
              <TouchableOpacity style={styles.imgBtn} onPress={pickImage}>
                <Text style={styles.imgBtnText}>
                  {draft.image ? 'Change Photo' : 'Add Photo (optional)'}
                </Text>
              </TouchableOpacity>

              <Text style={styles.label}>Title</Text>
              <TextInput
                style={styles.input}
                value={draft.title}
                onChangeText={(v) => setDraft((d) => ({ ...d, title: v }))}
                placeholder="What are you tracking?"
                placeholderTextColor="#9aa5b1"
              />

              <Text style={styles.label}>Category</Text>
              <View style={styles.catRow}>
                {categories.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[
                      styles.catChip,
                      draft.category === c.id && { backgroundColor: c.color },
                    ]}
                    onPress={() => setDraft((d) => ({ ...d, category: c.id }))}
                  >
                    <Text
                      style={[
                        styles.catChipText,
                        draft.category === c.id && styles.catChipTextSel,
                      ]}
                    >
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Trailer / Video Link (optional)</Text>
              <TextInput
                style={styles.input}
                value={draft.mediaUrl}
                onChangeText={(v) => setDraft((d) => ({ ...d, mediaUrl: v }))}
                placeholder="YouTube link"
                placeholderTextColor="#9aa5b1"
                autoCapitalize="none"
              />

              <Text style={styles.label}>Notes (optional)</Text>
              <TextInput
                style={[styles.input, { height: 70 }]}
                value={draft.notes}
                onChangeText={(v) => setDraft((d) => ({ ...d, notes: v }))}
                placeholder="Notes"
                placeholderTextColor="#9aa5b1"
                multiline
              />

              {isGameCategory(categories, draft.category) ? (
                <TouchableOpacity
                  style={styles.visitedRow}
                  onPress={() => setDraft((d) => ({ ...d, wantToBuy: !d.wantToBuy }))}
                >
                  <View style={[styles.checkbox, draft.wantToBuy && styles.checkboxDone]}>
                    {draft.wantToBuy ? <Text style={{ color: '#fff', fontSize: 13 }}>✓</Text> : null}
                  </View>
                  <Text style={{ fontSize: 14, color: INK }}>
                    Want to buy soon (already released, just don't own it yet)
                  </Text>
                </TouchableOpacity>
              ) : null}

              {!isMangaCategory(categories, draft.category) ? (
                <>
                  <TouchableOpacity
                    style={styles.visitedRow}
                    onPress={() =>
                      setDraft((d) => ({
                        ...d,
                        status: d.status === 'coming_soon' ? '' : 'coming_soon',
                      }))
                    }
                  >
                    <View
                      style={[
                        styles.checkbox,
                        draft.status === 'coming_soon' && styles.checkboxDone,
                      ]}
                    >
                      {draft.status === 'coming_soon' ? (
                        <Text style={{ color: '#fff', fontSize: 13 }}>✓</Text>
                      ) : null}
                    </View>
                    <Text style={{ fontSize: 14, color: INK }}>Coming soon</Text>
                  </TouchableOpacity>

                  {draft.status === 'coming_soon' ? (
                    <>
                      <Text style={styles.label}>Release Date (optional)</Text>
                      <Text style={[shared.tagline, { marginTop: -4, marginBottom: 6 }]}>
                        Pick the real date when you know it — that's the only way this shows up
                        on Calendar's Upcoming Releases. Free text is for when it's genuinely
                        unknown ("Fall 2026", "TBA").
                      </Text>
                      <View style={styles.dateModeRow}>
                        <TouchableOpacity
                          style={[styles.dateModeChip, !draft.releaseDateUnknown && styles.dateModeChipSel]}
                          onPress={() => setDraft((d) => ({ ...d, releaseDateUnknown: false, releaseDate: '' }))}
                        >
                          <Text style={[styles.dateModeChipText, !draft.releaseDateUnknown && styles.dateModeChipTextSel]}>
                            📅 Known date
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.dateModeChip, draft.releaseDateUnknown && styles.dateModeChipSel]}
                          onPress={() => setDraft((d) => ({ ...d, releaseDateUnknown: true, releaseDate: '' }))}
                        >
                          <Text style={[styles.dateModeChipText, draft.releaseDateUnknown && styles.dateModeChipTextSel]}>
                            ❓ Not sure yet
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {draft.releaseDateUnknown ? (
                        <TextInput
                          style={styles.input}
                          value={draft.releaseDate}
                          onChangeText={(v) => setDraft((d) => ({ ...d, releaseDate: v }))}
                          placeholder="Fall 2026, TBA, early 2027..."
                          placeholderTextColor="#9aa5b1"
                        />
                      ) : (
                        <>
                          <TouchableOpacity style={styles.input} onPress={() => setShowReleaseDatePicker(true)}>
                            <Text style={{ color: draft.releaseDate ? INK : '#9aa5b1', fontSize: 15 }}>
                              {draft.releaseDate ? formatReleaseDate(draft.releaseDate) : 'Tap to pick a date'}
                            </Text>
                          </TouchableOpacity>
                          {showReleaseDatePicker ? (
                            <DateTimePicker
                              value={
                                /^\d{4}-\d{2}-\d{2}$/.test(draft.releaseDate)
                                  ? new Date(draft.releaseDate + 'T00:00:00')
                                  : new Date()
                              }
                              mode="date"
                              onChange={(event, selected) => {
                                setShowReleaseDatePicker(false);
                                if (event.type !== 'dismissed' && selected) {
                                  const y = selected.getFullYear();
                                  const m = String(selected.getMonth() + 1).padStart(2, '0');
                                  const d = String(selected.getDate()).padStart(2, '0');
                                  setDraft((prev) => ({ ...prev, releaseDate: `${y}-${m}-${d}` }));
                                }
                              }}
                            />
                          ) : null}
                        </>
                      )}
                    </>
                  ) : null}
                </>
              ) : null}

              {isEpisodicCategory(categories, draft.category) ||
              isMangaCategory(categories, draft.category) ? (
                <>
                  <Text style={styles.label}>
                    {isMangaCategory(categories, draft.category)
                      ? 'Chapter Progress'
                      : 'Episode Progress'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={draft.epCurrent}
                      onChangeText={(v) =>
                        setDraft((d) => ({ ...d, epCurrent: v }))
                      }
                      placeholder="Current"
                      placeholderTextColor="#9aa5b1"
                      keyboardType="numeric"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={draft.epTotal}
                      onChangeText={(v) =>
                        setDraft((d) => ({ ...d, epTotal: v }))
                      }
                      placeholder="Total"
                      placeholderTextColor="#9aa5b1"
                      keyboardType="numeric"
                    />
                  </View>
                </>
              ) : null}

              {isEpisodicCategory(categories, draft.category) && !isMangaCategory(categories, draft.category) ? (
                <>
                  <Text style={styles.label}>Linked Manga (optional)</Text>
                  <Text style={[shared.tagline, { marginTop: -4, marginBottom: 8 }]}>
                    Pick a manga you already track and it joins this title's row - flip between
                    Anime and Manga with one tap, and it won't show up twice.
                  </Text>
                  {(() => {
                    const mangaOptions = items.filter(
                      (i) => !i.archived && i.id !== editingId && isMangaCategory(categories, i.category)
                    );
                    if (mangaOptions.length === 0) {
                      return (
                        <Text style={[shared.tagline, { marginBottom: 6 }]}>
                          No manga yet. Add it as its own entry in the Manga category first, then
                          link it here.
                        </Text>
                      );
                    }
                    return (
                      <View style={styles.catRow}>
                        <TouchableOpacity
                          style={[styles.catChip, !draft.linkedMangaId && styles.chipSel]}
                          onPress={() => setDraft((d) => ({ ...d, linkedMangaId: '' }))}
                        >
                          <Text style={[styles.catChipText, !draft.linkedMangaId && styles.catChipTextSel]}>
                            None
                          </Text>
                        </TouchableOpacity>
                        {mangaOptions.map((m) => (
                          <TouchableOpacity
                            key={m.id}
                            style={[
                              styles.catChip,
                              draft.linkedMangaId === m.id && { backgroundColor: '#d98a4e' },
                            ]}
                            onPress={() => setDraft((d) => ({ ...d, linkedMangaId: m.id }))}
                          >
                            <Text
                              style={[
                                styles.catChipText,
                                draft.linkedMangaId === m.id && styles.catChipTextSel,
                              ]}
                            >
                              📖 {m.title}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    );
                  })()}
                </>
              ) : null}

              {isEpisodicCategory(categories, draft.category) && !isMangaCategory(categories, draft.category) ? (
                <>
                  <Text style={styles.label}>Started Airing (optional)</Text>
                  <Text style={[shared.tagline, { marginTop: -4, marginBottom: 6 }]}>
                    The date episode 1 aired, for a weekly-release counter showing how many
                    episodes have come out so far — separate from how many you've watched.
                  </Text>
                  <TouchableOpacity style={styles.input} onPress={() => setShowAirDatePicker(true)}>
                    <Text style={{ color: draft.airDate ? INK : '#9aa5b1', fontSize: 15 }}>
                      {draft.airDate ? formatReleaseDate(draft.airDate) : 'Tap to pick a date'}
                    </Text>
                  </TouchableOpacity>
                  {draft.airDate ? (
                    <TouchableOpacity
                      style={{ alignItems: 'center', marginTop: 6 }}
                      onPress={() => setDraft((d) => ({ ...d, airDate: '' }))}
                    >
                      <Text style={{ fontSize: 12, color: DIM }}>Clear date</Text>
                    </TouchableOpacity>
                  ) : null}
                  {showAirDatePicker ? (
                    <DateTimePicker
                      value={
                        /^\d{4}-\d{2}-\d{2}$/.test(draft.airDate)
                          ? new Date(draft.airDate + 'T00:00:00')
                          : new Date()
                      }
                      mode="date"
                      onChange={(event, selected) => {
                        setShowAirDatePicker(false);
                        if (event.type !== 'dismissed' && selected) {
                          const y = selected.getFullYear();
                          const m = String(selected.getMonth() + 1).padStart(2, '0');
                          const d = String(selected.getDate()).padStart(2, '0');
                          setDraft((prev) => ({ ...prev, airDate: `${y}-${m}-${d}` }));
                        }
                      }}
                    />
                  ) : null}
                </>
              ) : null}

              {isGameCategory(categories, draft.category) ? (
                <>
                  <Text style={styles.label}>Track Main Story Completion (optional)</Text>
                  <TextInput
                    style={styles.input}
                    value={draft.progressLabel}
                    onChangeText={(v) => setDraft((d) => ({ ...d, progressLabel: v }))}
                    placeholder="Main Story Missions, Chapters..."
                    placeholderTextColor="#9aa5b1"
                  />
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={draft.progressCurrent}
                      onChangeText={(v) => setDraft((d) => ({ ...d, progressCurrent: v }))}
                      placeholder="Current"
                      placeholderTextColor="#9aa5b1"
                      keyboardType="numeric"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={draft.progressTotal}
                      onChangeText={(v) => setDraft((d) => ({ ...d, progressTotal: v }))}
                      placeholder="Total"
                      placeholderTextColor="#9aa5b1"
                      keyboardType="numeric"
                    />
                  </View>
                  {Number(draft.progressTotal) > 0 ? (
                    <Text style={{ color: '#9aa5b1', fontSize: 12, marginTop: 6 }}>
                      = {Math.round((Number(draft.progressCurrent) / Number(draft.progressTotal)) * 100)}% complete
                      (overrides the manual % below)
                    </Text>
                  ) : null}

                  <Text style={[styles.label, { marginTop: 14 }]}>Completion %</Text>
                  <TextInput
                    style={styles.input}
                    value={draft.gamePercent}
                    onChangeText={(v) =>
                      setDraft((d) => ({ ...d, gamePercent: v }))
                    }
                    placeholder={Number(draft.progressTotal) > 0 ? 'Auto-calculated above' : '0-100'}
                    placeholderTextColor="#9aa5b1"
                    keyboardType="numeric"
                    editable={!(Number(draft.progressTotal) > 0)}
                  />
                </>
              ) : null}

              <TouchableOpacity style={styles.saveBtn} onPress={saveItem}>
                <Text style={styles.saveBtnText}>
                  {editingId ? 'Save Changes' : 'Add'}
                </Text>
              </TouchableOpacity>

              {editingId ? (
                <TouchableOpacity style={styles.deleteBtn} onPress={deleteItem}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setModalOpen(false)}
              >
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
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 4 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: CARD,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    position: 'relative',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  iconBtnText: { fontSize: 17 },
  finishedBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#3f8f82',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishedBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  finishedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  finishedThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 12,
  },
  finishedThumbImg: { width: '100%', height: '100%' },
  finishedThumbLetter: { color: GOLD, fontSize: 18, fontWeight: '800' },
  finishedTitle: { color: INK, fontSize: 14.5, fontWeight: '700' },
  finishedSub: { color: DIM, fontSize: 11.5, marginTop: 2 },
  finishedDate: { color: '#4fb894', fontSize: 11.5, marginTop: 2, fontWeight: '700' },
  finishedAction: { paddingHorizontal: 8, paddingVertical: 6 },
  finishedActionText: { color: '#8fc4e8', fontSize: 12, fontWeight: '700' },
  iconBtnActive: { backgroundColor: GOLD },
  chipSel: { backgroundColor: GOLD, borderColor: GOLD },
  // Bottom padding keeps the + button from sitting on top of the last row.
  modeRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: '#0b1411',
    overflow: 'hidden',
    marginBottom: 14,
  },
  modeBtn: { paddingHorizontal: 22, paddingVertical: 8 },
  modeBtnText: { color: DIM, fontSize: 14, fontWeight: '800' },
  modeBtnTextOn: { color: '#0a1503' },
  linkMangaBtn: {
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 14,
  },
  linkMangaText: { color: DIM, fontSize: 13.5, fontWeight: '700' },
  dialBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(3,8,6,0.72)' },
  dialItem: { position: 'absolute', right: 20 },
  dialRow: { flexDirection: 'row', alignItems: 'center' },
  dialLabel: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 10,
  },
  dialLabelText: { color: INK, fontSize: 14.5, fontWeight: '800' },
  dialBubble: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  dialBubbleText: { color: '#fff', fontSize: 18, fontWeight: '900' },
  pageDots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginBottom: 10 },
  pageDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)' },
  pageDotOn: { width: 16, backgroundColor: GOLD },
  pageHint: { color: '#5d7268', fontSize: 11, marginLeft: 8 },
  list: { paddingTop: 2, paddingBottom: 110 },
  listSimple: { paddingTop: 2, paddingBottom: 110 },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sortLabel: { color: DIM, fontSize: 12, fontWeight: '700', marginRight: 2 },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#13221d',
    borderWidth: 1,
    borderColor: BORDER,
  },
  rerankChip: { backgroundColor: GOLD, borderColor: GOLD },
  sortChipSel: { borderColor: GOLD, backgroundColor: GOLD },
  sortChipText: { color: DIM, fontSize: 12.5, fontWeight: '700' },
  sortChipTextSel: { color: '#1a1f27' },
  grid: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between',
    paddingTop: 4,
    // Breaks out of the screen's usual 16px side padding by 6px a side -
    // TrackerCard.js sizes each card assuming a 10px edge inset (16-6),
    // so change that constant too if this one changes.
    marginHorizontal: -6,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
    borderLeftWidth: 5,
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderTopColor: BORDER,
    borderRightColor: BORDER,
    borderBottomColor: BORDER,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  thumbWrap: {},
  thumbPoster: {
    width: 100,
    height: 148,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  thumbVideoWrap: {
    width: 170,
    height: 148,
    borderRadius: 12,
    backgroundColor: '#000',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  thumbVideo: { width: '100%', height: '100%' },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  thumbLetter: { fontSize: 36, fontWeight: '700', color: '#fff' },
  playBadge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBadgeText: {
    fontSize: 26,
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center' },
  cardTitle: { fontSize: 19, fontWeight: '700', color: INK, flex: 1 },
  cardMeta: { fontSize: 13, color: DIM, marginTop: 2, textTransform: 'uppercase', fontWeight: '700' },
  stampRow: { marginTop: 6, alignItems: 'flex-start' },
  stamp: {
    backgroundColor: '#332a13',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#f0dfb0',
  },
  stampText: { color: GOLD, fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  releaseText: { fontSize: 13, color: DIM, fontWeight: '700', marginTop: 4 },
  progressRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressLabel: { fontSize: 13, color: DIM, marginLeft: 8, fontWeight: '700' },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  fabText: { color: '#0a1503', fontSize: 30, fontWeight: '400', marginTop: -2 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: CARD,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 40,
    maxHeight: '90%',
  },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: INK, marginBottom: 12, textAlign: 'center' },
  imgPreview: { width: '100%', height: 160, borderRadius: 12, marginBottom: 10 },
  imgBtn: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 4,
  },
  imgBtnText: { color: INK, fontSize: 14, fontWeight: '500' },
  counterBig: { fontSize: 48, fontWeight: '800', color: INK, textAlign: 'center', marginTop: 8 },
  counterRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginVertical: 20 },
  counterBtn: {
    backgroundColor: '#13221d',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  counterBtnText: { fontSize: 16, fontWeight: '700', color: INK },
  label: { fontSize: 12, fontWeight: '600', color: DIM, marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: '#13221d',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: INK,
  },
  catRow: { flexDirection: 'row', flexWrap: 'wrap' },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#13221d',
    marginRight: 8,
    marginBottom: 8,
  },
  catChipText: { fontSize: 13, color: INK, fontWeight: '600' },
  catChipTextSel: { color: '#fff' },
  visitedRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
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
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  colorDot: { width: 34, height: 34, borderRadius: 17, marginRight: 10, marginBottom: 10 },
  colorDotSel: { borderWidth: 3, borderColor: INK },
  saveBtn: {
    backgroundColor: GOLD,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  saveBtnText: { color: '#0a1503', fontSize: 16, fontWeight: '700' },
  saveBtnAlt: { backgroundColor: CARD, borderWidth: 1, borderColor: GOLD, marginTop: 10 },
  saveBtnTextAlt: { color: GOLD },
  deleteBtn: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  deleteBtnText: { color: ROSE, fontSize: 14, fontWeight: '600' },
  cancelBtn: { paddingVertical: 10, alignItems: 'center', marginTop: 2 },
  cancelBtnText: { color: DIM, fontSize: 14 },

  // Header + quick-filter chip row, visually boxed off from the grid below
  // so the controls read as their own strip instead of floating loose
  // above the list.
  headerSection: {
    backgroundColor: CARD,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    marginBottom: 12,
  },
  quickFilterScroll: { flexGrow: 0, flexShrink: 0, marginHorizontal: -16, marginBottom: 14 },
  quickFilterRow: { paddingHorizontal: 16, gap: 8 },
  quickChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
  },
  quickChipSel: { backgroundColor: GOLD, borderColor: GOLD },
  quickChipText: { color: '#cfe3d6', fontSize: 13, fontWeight: '700' },
  quickChipTextSel: { color: '#1a1f27' },

  // Known-date / Not-sure-yet toggle for Release Date.
  dateModeRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  dateModeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#13221d',
    borderWidth: 1,
    borderColor: BORDER,
  },
  dateModeChipSel: { backgroundColor: GOLD, borderColor: GOLD },
  dateModeChipText: { color: DIM, fontSize: 13, fontWeight: '700' },
  dateModeChipTextSel: { color: '#1a1f27' },
});
