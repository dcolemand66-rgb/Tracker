import React, { useState, useEffect } from 'react';
import {
  Animated,
  View,
  Text,
  TouchableOpacity,
  Image,
  Modal,
  StyleSheet,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import YoutubePlayer from 'react-native-youtube-iframe';
import { INK, DIM, CARD, BORDER, GOLD } from './theme';
import { releasedEpisodeCount, daysUntilRelease, daysUntilFinale } from './trackerMath';
import ProgressSlider from './ProgressSlider';
import usePopOnIncrease from './usePop';

const POSTER_W = 74;
const POSTER_H = 108;
const MANGA_COLOR = '#d98a4e';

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
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatCountdown(releaseDate) {
  if (!releaseDate) return 'Date TBA';
  const days = daysUntilRelease(releaseDate);
  if (days == null) return releaseDate;
  if (days <= 0) return 'Out today';
  if (days === 1) return 'In 1 day';
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} wk`;
  return formatReleaseDate(releaseDate);
}

// A value shown on screen the instant it changes (drag or tap), then kept
// in sync with whatever the saved item says.
function useLocal(value) {
  const [v, setV] = useState(value);
  useEffect(() => {
    setV(value);
  }, [value]);
  return [v, setV];
}

function clamp(n, total) {
  let x = Math.max(0, n);
  if (total > 0) x = Math.min(total, x);
  return x;
}

// Detailed list row.
//   drag the bar -> set progress (Ep / Ch / %), saved when you let go
//   tap row      -> exact counter (+/-)   |   long-press -> edit
//   tap poster   -> full-size image
// An anime/TV title linked to a manga entry gets an Anime | Manga switch;
// the manga side shows (and edits) that linked entry's own chapter progress.
function TrackerRow({
  item,
  linked, // the linked manga item, or null
  color,
  label,
  rank,
  completion,
  isGame,
  isManga,
  isEpisodic,
  isMovie,
  onEdit,
  onManageProgress,
  onSetEpisode,
  onSetGame,
  onToggleWatched,
  onArchive,
}) {
  const [imageOpen, setImageOpen] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [useMaxRes, setUseMaxRes] = useState(true);
  const [mode, setMode] = useState('anime'); // 'anime' | 'manga'
  const insets = useSafeAreaInsets();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  // Bounce + floating "+N" whenever SAVED progress goes up.
  const pop = usePopOnIncrease(
    (Number(item.epCurrent) || 0) + (Number(item.gamePercent) || 0) + (Number(linked && linked.epCurrent) || 0)
  );

  const epTotal = Number(item.epTotal) || 0;
  const mangaTotal = Number(linked && linked.epTotal) || 0;
  const [epCur, setEpCur] = useLocal(Number(item.epCurrent) || 0);
  const [gamePct, setGamePct] = useLocal(Number(item.gamePercent) || 0);
  const [mangaCur, setMangaCur] = useLocal(Number(linked && linked.epCurrent) || 0);

  const comingSoon = item.status === 'coming_soon';
  const wantToBuy = !!item.wantToBuy && !comingSoon;
  const ytId = item.mediaUrl ? getYouTubeId(item.mediaUrl) : null;

  const canManga = isEpisodic && !isManga && !comingSoon;
  const hasManga = !!linked;
  const showManga = canManga && hasManga && mode === 'manga';

  const animeFinished = isMovie ? !!item.watched : isGame ? gamePct >= 100 : epTotal > 0 && epCur >= epTotal;
  const mangaFinished = mangaTotal > 0 && mangaCur >= mangaTotal;
  const finished = showManga ? mangaFinished : animeFinished;

  const released = isEpisodic && !isManga && epTotal > 0 ? releasedEpisodeCount(item.airDate, epTotal) : null;
  const stillAiring = released != null && released < epTotal;

  const accent = showManga ? MANGA_COLOR : color;
  const ownPoster = item.image
    ? item.image
    : ytId
    ? `https://img.youtube.com/vi/${ytId}/${useMaxRes ? 'maxresdefault' : 'hqdefault'}.jpg`
    : null;
  const posterUri = showManga && linked.image ? linked.image : ownPoster;

  // What the slider / status line show for the current mode.
  const cur = showManga ? mangaCur : isGame ? gamePct : epCur;
  const total = showManga ? mangaTotal : isGame ? 100 : epTotal;
  const unit = showManga || isManga ? 'Ch' : 'Ep';
  let statusText = '';
  if (!comingSoon && !isMovie) {
    if (isGame && !showManga) {
      statusText = gamePct > 0 ? `${gamePct}% complete` : 'Not played yet';
    } else if (total > 0) {
      statusText = `${unit} ${cur} of ${total}`;
    } else {
      statusText = cur > 0 ? `${unit} ${cur} so far` : 'Not started';
    }
    if (released != null && !showManga && !finished) statusText += `  ·  ${released}/${epTotal} aired`;
    // Days until the final episode airs - only while it's still airing
    // (null once fully aired, and skipped once you've finished watching).
    const finaleDays = isEpisodic && !isManga && !showManga && !finished ? daysUntilFinale(item.airDate, epTotal) : null;
    if (finaleDays != null) {
      statusText += finaleDays === 0 ? '  ·  finale today' : `  ·  ${finaleDays}d to finale`;
    }
  }

  let leftPct = null;
  if (showManga) {
    if (mangaTotal > 0 && mangaCur < mangaTotal) leftPct = 100 - Math.round((mangaCur / mangaTotal) * 100);
  } else if (completion) {
    leftPct = completion.remainingPercent;
  }

  const trackable = !comingSoon && !wantToBuy && !isMovie && (showManga || isGame || isEpisodic || isManga);
  const useSlider = trackable && total > 0;
  const useButtons = trackable && total === 0; // ongoing, no known total: nothing to drag along

  function setValue(next) {
    if (showManga) setMangaCur(next);
    else if (isGame) setGamePct(next);
    else setEpCur(next);
  }
  function commit(next) {
    if (showManga) onSetEpisode(linked, next);
    else if (isGame) onSetGame(item, next);
    else onSetEpisode(item, next);
  }
  function step(delta) {
    const next = clamp(cur + delta, total);
    if (next === cur) return;
    setValue(next);
    commit(next);
  }

  const onRowPress = trackable && !showManga ? () => onManageProgress(item) : () => onEdit(item);
  const playerHeight = Math.round(winWidth * (9 / 16));

  return (
    <Animated.View style={[styles.row, { borderLeftColor: accent, transform: [{ scale: pop.scale }] }]}>
      <Animated.Text
        pointerEvents="none"
        style={[styles.popText, { color: accent, opacity: pop.floatOpacity, transform: [{ translateY: pop.floatY }] }]}
      >
        +{pop.delta} ✨
      </Animated.Text>
      {rank != null ? (
        <View style={styles.rankCol}>
          <Text style={[styles.rankText, rank <= 3 && { color: GOLD }]}>{rank}</Text>
        </View>
      ) : null}

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => posterUri && setImageOpen(true)}
        style={[styles.posterFrame, { borderColor: accent }]}
      >
        {posterUri ? (
          <Image
            source={{ uri: posterUri }}
            style={styles.poster}
            resizeMode="cover"
            onError={() => item.image || setUseMaxRes(false)}
          />
        ) : (
          <View style={[styles.poster, styles.posterPlaceholder, { backgroundColor: accent }]}>
            <Text style={styles.posterLetter}>{(item.title || '?').charAt(0).toUpperCase()}</Text>
          </View>
        )}
        {ytId && comingSoon ? (
          <View style={styles.playBadge} pointerEvents="none">
            <Text style={styles.playBadgeText}>▶</Text>
          </View>
        ) : null}
      </TouchableOpacity>

      <Pressable style={styles.info} onPress={onRowPress} onLongPress={() => onEdit(item)} delayLongPress={400}>
        {/* Title - up to two lines so long names aren't cut off */}
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>

        {/* Tags + % left */}
        <View style={[styles.line, { marginTop: 4 }]}>
          <View
            style={[
              styles.pill,
              showManga
                ? { backgroundColor: MANGA_COLOR + '2A', borderColor: MANGA_COLOR + '66' }
                : { backgroundColor: color + '2A', borderColor: color + '55' },
            ]}
          >
            <Text style={[styles.pillText, { color: accent }]}>{showManga ? 'Manga' : label}</Text>
          </View>
          {stillAiring && !showManga ? (
            <View style={[styles.pill, { backgroundColor: '#9a5c8f33', borderColor: '#9a5c8f66' }]}>
              <Text style={[styles.pillText, { color: '#c98bbd' }]}>Airing</Text>
            </View>
          ) : null}
          {showManga ? (
            <Text style={styles.linkedTitle} numberOfLines={1}>
              {linked.title}
            </Text>
          ) : null}
          <View style={{ flex: 1 }} />
          {leftPct != null ? (
            <Text style={[styles.leftText, showManga && { color: MANGA_COLOR }]}>
              {leftPct}% left
            </Text>
          ) : null}
        </View>

        {/* Status + Anime | Manga switch */}
        <View style={[styles.line, { marginTop: 5 }]}>
          {comingSoon ? (
            <Text style={styles.statusLine}>📅 {formatCountdown(item.releaseDate)}</Text>
          ) : wantToBuy ? (
            <Text style={styles.statusLine}>🛒 Released — not owned yet</Text>
          ) : isMovie ? (
            <Text style={[styles.statusLine, finished && { color: '#4fb894' }]}>
              {finished ? '✓ Watched' : 'Not watched yet'}
            </Text>
          ) : (
            <Text style={[styles.statusLine, finished && { color: '#4fb894' }]} numberOfLines={1}>
              {finished ? '✓ ' : ''}
              {statusText}
            </Text>
          )}
          {canManga && hasManga ? (
            <View style={styles.switchWrap}>
              <TouchableOpacity
                style={[styles.switchBtn, !showManga && { backgroundColor: color }]}
                onPress={() => setMode('anime')}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 0 }}
              >
                <Text style={[styles.switchText, !showManga && styles.switchTextOn]}>Anime</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.switchBtn, showManga && { backgroundColor: MANGA_COLOR }]}
                onPress={() => setMode('manga')}
                hitSlop={{ top: 8, bottom: 8, left: 0, right: 6 }}
              >
                <Text style={[styles.switchText, showManga && styles.switchTextOn]}>Manga</Text>
              </TouchableOpacity>
            </View>
          ) : canManga ? (
            <TouchableOpacity onPress={() => onEdit(item)} hitSlop={8}>
              <Text style={styles.addManga}>🔗 Link manga</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Drag-to-set bar + occasional action button */}
        <View style={[styles.line, { marginTop: 2 }]}>
          {useSlider ? (
            <ProgressSlider value={cur} total={total} color={accent} onLive={setValue} onCommit={commit} />
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {useButtons ? (
            <>
              <TouchableOpacity style={[styles.stepBtn, { borderColor: accent }]} onPress={() => step(-1)} hitSlop={6}>
                <Text style={[styles.stepBtnText, { color: accent }]}>−1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.stepBtn, { borderColor: accent, backgroundColor: accent + '26' }]}
                onPress={() => step(1)}
                hitSlop={6}
              >
                <Text style={[styles.stepBtnText, { color: accent }]}>+1</Text>
              </TouchableOpacity>
            </>
          ) : null}
          {isMovie && !comingSoon ? (
            <TouchableOpacity
              style={[styles.stepBtn, { borderColor: color }]}
              onPress={() => onToggleWatched && onToggleWatched(item)}
              hitSlop={6}
            >
              <Text style={[styles.stepBtnText, { color }]}>{finished ? '↺ Unwatch' : '✓ Watched'}</Text>
            </TouchableOpacity>
          ) : null}
          {finished && !showManga && onArchive && !isMovie ? (
            <TouchableOpacity style={[styles.stepBtn, styles.archiveBtn]} onPress={() => onArchive(item)} hitSlop={6}>
              <Text style={styles.archiveBtnText}>🏁 Finish</Text>
            </TouchableOpacity>
          ) : null}
          {ytId && comingSoon ? (
            <TouchableOpacity style={[styles.stepBtn, { borderColor: color }]} onPress={() => setTrailerOpen(true)} hitSlop={6}>
              <Text style={[styles.stepBtnText, { color }]}>▶ Trailer</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </Pressable>

      <Modal visible={imageOpen} transparent animationType="fade" onRequestClose={() => setImageOpen(false)}>
        <Pressable style={styles.lightbox} onPress={() => setImageOpen(false)}>
          {posterUri ? (
            <Image
              source={{ uri: posterUri }}
              style={{ width: winWidth - 24, height: winHeight * 0.8 }}
              resizeMode="contain"
            />
          ) : null}
          <Text style={styles.lightboxTitle}>{showManga ? linked.title : item.title}</Text>
        </Pressable>
      </Modal>

      <Modal visible={trailerOpen} animationType="slide" onRequestClose={() => setTrailerOpen(false)}>
        <View style={[styles.trailerModal, { paddingTop: insets.top }]}>
          <View style={{ height: playerHeight }}>
            {ytId ? <YoutubePlayer height={playerHeight} videoId={ytId} play={trailerOpen} /> : null}
          </View>
          <TouchableOpacity style={styles.trailerClose} onPress={() => setTrailerOpen(false)}>
            <Text style={styles.trailerCloseText}>Close</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </Animated.View>
  );
}

// Handlers are stable and an item object only changes when THAT item
// changes, so tapping or dragging one row re-renders only that row.
function areEqual(a, b) {
  return (
    a.item === b.item &&
    a.linked === b.linked &&
    a.color === b.color &&
    a.label === b.label &&
    a.rank === b.rank &&
    a.isGame === b.isGame &&
    a.isManga === b.isManga &&
    a.isEpisodic === b.isEpisodic &&
    a.isMovie === b.isMovie &&
    (a.completion ? a.completion.remainingPercent : null) === (b.completion ? b.completion.remainingPercent : null)
  );
}

export default React.memo(TrackerRow, areEqual);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    borderLeftWidth: 4,
    paddingVertical: 10,
    paddingRight: 12,
    paddingLeft: 10,
    marginBottom: 9,
  },
  popText: { position: 'absolute', top: 6, right: 12, fontSize: 14, fontWeight: '900', zIndex: 5 },
  rankCol: { width: 24, alignItems: 'center', marginRight: 4 },
  rankText: { color: DIM, fontSize: 16, fontWeight: '800' },
  posterFrame: {
    width: POSTER_W + 4,
    height: POSTER_H + 4,
    borderWidth: 2,
    borderRadius: 10,
    overflow: 'hidden',
    marginRight: 12,
    backgroundColor: '#0b1411',
  },
  poster: { width: POSTER_W, height: POSTER_H },
  posterPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  posterLetter: { color: '#fff', fontSize: 30, fontWeight: '700' },
  playBadge: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  playBadgeText: { fontSize: 22, color: '#fff', textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6 },
  info: { flex: 1, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: INK, fontSize: 16.5, fontWeight: '700', lineHeight: 21 },
  leftText: { color: GOLD, fontSize: 12.5, fontWeight: '800' },
  linkedTitle: { color: DIM, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  pill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, borderWidth: 1 },
  pillText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },
  statusLine: { flex: 1, color: DIM, fontSize: 13, fontWeight: '700' },
  switchWrap: {
    flexDirection: 'row',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: '#0b1411',
    overflow: 'hidden',
  },
  switchBtn: { paddingHorizontal: 10, paddingVertical: 4 },
  switchText: { color: DIM, fontSize: 11.5, fontWeight: '800' },
  switchTextOn: { color: '#0a1503' },
  addManga: { color: DIM, fontSize: 12, fontWeight: '700' },
  stepBtn: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    height: 32,
    minWidth: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 13.5, fontWeight: '800' },
  archiveBtn: { borderColor: '#4fb894', backgroundColor: '#4fb89422' },
  archiveBtnText: { color: '#4fb894', fontSize: 12.5, fontWeight: '800' },
  lightbox: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  lightboxTitle: { color: INK, fontSize: 15, fontWeight: '700', marginTop: 10 },
  trailerModal: { flex: 1, backgroundColor: '#000' },
  trailerClose: { alignSelf: 'center', marginTop: 20, paddingHorizontal: 24, paddingVertical: 10 },
  trailerCloseText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
