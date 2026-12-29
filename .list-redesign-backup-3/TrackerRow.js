import React, { useState, useEffect } from 'react';
import {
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
import { releasedEpisodeCount, daysUntilRelease } from './trackerMath';

const POSTER_W = 62;
const POSTER_H = 90;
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

// A value shown on screen the instant it's tapped, then kept in sync with
// whatever the saved item says. The save goes through the whole app's state
// (and out to storage), which is what made +1 feel slow - the row no longer
// waits for that round trip before it updates.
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

// Compact list row.
//   tap        -> quick progress counter (or edit when there's nothing to count)
//   long-press -> edit
//   tap poster -> full-size image
// Anime rows with manga info get an Anime | Manga switch that flips the
// row between the two sets of progress.
function TrackerRow({
  item,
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
  onSetManga,
  onToggleWatched,
  onArchive,
}) {
  const [imageOpen, setImageOpen] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [useMaxRes, setUseMaxRes] = useState(true);
  const [mode, setMode] = useState('anime'); // 'anime' | 'manga'
  const insets = useSafeAreaInsets();
  const { width: winWidth, height: winHeight } = useWindowDimensions();

  const epTotal = Number(item.epTotal) || 0;
  const mangaTotal = Number(item.mangaTotal) || 0;
  const [epCur, setEpCur] = useLocal(Number(item.epCurrent) || 0);
  const [gamePct, setGamePct] = useLocal(Number(item.gamePercent) || 0);
  const [mangaCur, setMangaCur] = useLocal(Number(item.mangaCurrent) || 0);

  const comingSoon = item.status === 'coming_soon';
  const wantToBuy = !!item.wantToBuy && !comingSoon;
  const ytId = item.mediaUrl ? getYouTubeId(item.mediaUrl) : null;

  // Only anime/TV rows carry the extra manga info (a manga-category row
  // already IS the manga).
  const canManga = isEpisodic && !isManga && !comingSoon;
  const hasManga = mangaCur > 0 || mangaTotal > 0;
  const showManga = canManga && hasManga && mode === 'manga';

  const animeFinished = isMovie ? !!item.watched : isGame ? gamePct >= 100 : epTotal > 0 && epCur >= epTotal;
  const mangaFinished = mangaTotal > 0 && mangaCur >= mangaTotal;
  const finished = showManga ? mangaFinished : animeFinished;

  const released = isEpisodic && !isManga && epTotal > 0 ? releasedEpisodeCount(item.airDate, epTotal) : null;
  const stillAiring = released != null && released < epTotal;

  const accent = showManga ? MANGA_COLOR : color;
  const posterUri = item.image
    ? item.image
    : ytId
    ? `https://img.youtube.com/vi/${ytId}/${useMaxRes ? 'maxresdefault' : 'hqdefault'}.jpg`
    : null;

  // What the bar / status line show for the current mode.
  let pct = null;
  let statusText = '';
  if (!comingSoon && !isMovie) {
    if (showManga) {
      if (mangaTotal > 0) {
        pct = Math.min(100, Math.round((mangaCur / mangaTotal) * 100));
        statusText = `Ch ${mangaCur}/${mangaTotal}`;
      } else {
        statusText = mangaCur > 0 ? `Ch ${mangaCur} so far` : 'Not started';
      }
    } else if (isGame) {
      if (gamePct > 0) {
        pct = gamePct;
        statusText = `${gamePct}%`;
      } else {
        statusText = 'Not played yet';
      }
    } else if (epTotal > 0) {
      pct = Math.min(100, Math.round((epCur / epTotal) * 100));
      statusText = `${isManga ? 'Ch' : 'Ep'} ${epCur}/${epTotal}`;
    } else if (epCur > 0) {
      statusText = `${isManga ? 'Ch' : 'Ep'} ${epCur} so far`;
    } else {
      statusText = 'Not started';
    }
  }

  // Priority badge. In manga mode it reflects the manga's own progress;
  // the list's ranking order itself always follows the main (anime) progress.
  let leftPct = null;
  let leftDays = null;
  if (showManga) {
    if (mangaTotal > 0 && mangaCur < mangaTotal) leftPct = 100 - Math.round((mangaCur / mangaTotal) * 100);
  } else if (completion) {
    leftPct = completion.remainingPercent;
    leftDays = completion.days;
  }

  const canStep =
    !comingSoon && !wantToBuy && !isMovie && !finished && (showManga || isGame || isEpisodic || isManga);

  function step(delta) {
    if (showManga) {
      const next = clamp(mangaCur + delta, mangaTotal);
      if (next === mangaCur) return;
      setMangaCur(next);
      onSetManga(item, next);
    } else if (isGame) {
      const next = clamp(gamePct + delta, 100);
      if (next === gamePct) return;
      setGamePct(next);
      onSetGame(item, next);
    } else {
      const next = clamp(epCur + delta, epTotal);
      if (next === epCur) return;
      setEpCur(next);
      onSetEpisode(item, next);
    }
  }

  const trackable = !comingSoon && !showManga && (isGame || isEpisodic || isManga);
  const onRowPress = trackable ? () => onManageProgress(item) : () => onEdit(item);
  const playerHeight = Math.round(winWidth * (9 / 16));

  return (
    <View style={[styles.row, { borderLeftColor: accent }]}>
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

      <Pressable
        style={styles.info}
        onPress={onRowPress}
        onLongPress={() => onEdit(item)}
        delayLongPress={400}
      >
        {/* Line 1: title + % left */}
        <View style={styles.line}>
          <Text style={styles.title} numberOfLines={1}>
            {item.title}
          </Text>
          {leftPct != null ? (
            <Text style={styles.leftText}>
              {leftPct}% left{leftDays ? ` · ~${leftDays}d` : ''}
            </Text>
          ) : null}
        </View>

        {/* Line 2: tags + status + Anime|Manga switch */}
        <View style={[styles.line, { marginTop: 3 }]}>
          <View style={[styles.pill, { backgroundColor: color + '2A', borderColor: color + '55' }]}>
            <Text style={[styles.pillText, { color }]}>{label}</Text>
          </View>
          {comingSoon ? (
            <Text style={styles.statusLine}>📅 {formatCountdown(item.releaseDate)}</Text>
          ) : wantToBuy ? (
            <Text style={styles.statusLine}>🛒 Not owned yet</Text>
          ) : isMovie ? (
            <Text style={[styles.statusLine, finished && { color: '#4fb894' }]}>
              {finished ? '✓ Watched' : 'Not watched'}
            </Text>
          ) : (
            <Text style={[styles.statusLine, finished && { color: '#4fb894' }]} numberOfLines={1}>
              {finished ? '✓ ' : ''}
              {statusText}
              {released != null && !showManga && !finished ? ` · ${released}/${epTotal} out` : ''}
            </Text>
          )}
          {stillAiring && !showManga ? (
            <View style={[styles.pill, { backgroundColor: '#9a5c8f33', borderColor: '#9a5c8f66' }]}>
              <Text style={[styles.pillText, { color: '#c98bbd' }]}>AIRING</Text>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          {canManga && hasManga ? (
            <View style={styles.switchWrap}>
              <TouchableOpacity
                style={[styles.switchBtn, !showManga && { backgroundColor: color }]}
                onPress={() => setMode('anime')}
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 0 }}
              >
                <Text style={[styles.switchText, !showManga && styles.switchTextOn]}>Anime</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.switchBtn, showManga && { backgroundColor: MANGA_COLOR }]}
                onPress={() => setMode('manga')}
                hitSlop={{ top: 6, bottom: 6, left: 0, right: 4 }}
              >
                <Text style={[styles.switchText, showManga && styles.switchTextOn]}>Manga</Text>
              </TouchableOpacity>
            </View>
          ) : canManga ? (
            <TouchableOpacity onPress={() => onEdit(item)} hitSlop={8}>
              <Text style={styles.addManga}>+ Manga</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Line 3: bar + quick actions */}
        <View style={[styles.line, { marginTop: 7 }]}>
          {pct != null && !comingSoon ? (
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: accent }]} />
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {canStep ? (
            <>
              <TouchableOpacity style={[styles.stepBtn, { borderColor: accent }]} onPress={() => step(-1)} hitSlop={6}>
                <Text style={[styles.stepBtnText, { color: accent }]}>−1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.stepBtn, styles.stepBtnPlus, { borderColor: accent, backgroundColor: accent + '26' }]}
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
          <Text style={styles.lightboxTitle}>{item.title}</Text>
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
    </View>
  );
}

// The parent hands every row the same stable callbacks, and an item object
// only changes when THAT item changes - so tapping +1 on one row re-renders
// only that row instead of all 40+.
function areEqual(a, b) {
  return (
    a.item === b.item &&
    a.color === b.color &&
    a.label === b.label &&
    a.rank === b.rank &&
    a.isGame === b.isGame &&
    a.isManga === b.isManga &&
    a.isEpisodic === b.isEpisodic &&
    a.isMovie === b.isMovie &&
    (a.completion ? a.completion.remainingPercent : null) === (b.completion ? b.completion.remainingPercent : null) &&
    (a.completion ? a.completion.days : null) === (b.completion ? b.completion.days : null)
  );
}

export default React.memo(TrackerRow, areEqual);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    borderLeftWidth: 3,
    paddingVertical: 7,
    paddingRight: 9,
    paddingLeft: 8,
    marginBottom: 6,
  },
  rankCol: { width: 22, alignItems: 'center', marginRight: 4 },
  rankText: { color: DIM, fontSize: 15, fontWeight: '800' },
  posterFrame: {
    width: POSTER_W + 4,
    height: POSTER_H + 4,
    borderWidth: 2,
    borderRadius: 9,
    overflow: 'hidden',
    marginRight: 10,
    backgroundColor: '#0b1411',
  },
  poster: { width: POSTER_W, height: POSTER_H },
  posterPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  posterLetter: { color: '#fff', fontSize: 26, fontWeight: '700' },
  playBadge: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  playBadgeText: { fontSize: 20, color: '#fff', textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6 },
  info: { flex: 1, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, color: INK, fontSize: 15, fontWeight: '700' },
  leftText: { color: GOLD, fontSize: 11.5, fontWeight: '800' },
  pill: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, borderWidth: 1 },
  pillText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },
  statusLine: { color: DIM, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  switchWrap: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: '#0b1411',
    overflow: 'hidden',
  },
  switchBtn: { paddingHorizontal: 8, paddingVertical: 3 },
  switchText: { color: DIM, fontSize: 10.5, fontWeight: '800' },
  switchTextOn: { color: '#0a1503' },
  addManga: { color: DIM, fontSize: 11, fontWeight: '700' },
  barTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 3 },
  stepBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 30,
    minWidth: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnPlus: { minWidth: 46 },
  stepBtnText: { fontSize: 13, fontWeight: '800' },
  archiveBtn: { borderColor: '#4fb894', backgroundColor: '#4fb89422' },
  archiveBtnText: { color: '#4fb894', fontSize: 12, fontWeight: '800' },
  lightbox: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  lightboxTitle: { color: INK, fontSize: 15, fontWeight: '700', marginTop: 10 },
  trailerModal: { flex: 1, backgroundColor: '#000' },
  trailerClose: { alignSelf: 'center', marginTop: 20, paddingHorizontal: 24, paddingVertical: 10 },
  trailerCloseText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
