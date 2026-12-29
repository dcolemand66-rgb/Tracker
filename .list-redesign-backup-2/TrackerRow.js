import React, { useState } from 'react';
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

const POSTER_W = 84;
const POSTER_H = 122;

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

// One row of the Tracker list. The poster stays large and uncropped-feeling
// on the left, and the priority information (rank, % left, est. days) sits
// right next to it - so what used to need a second tab to see is now part
// of the row itself.
//
//   tap        -> quick progress counter (or edit, when there's nothing to count)
//   long-press -> edit
//   tap poster -> full-size image
export default function TrackerRow({
  item,
  color,
  label,
  rank, // 1-based priority rank, or null when this row isn't ranked
  completion, // result of estimateCompletion(), or null
  isGame,
  isManga,
  isEpisodic,
  isMovie,
  onEdit,
  onManageProgress,
  onAdjustEpisode,
  onAdjustGamePercent,
  onToggleWatched,
  onArchive,
}) {
  const [imageOpen, setImageOpen] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [useMaxRes, setUseMaxRes] = useState(true);
  const insets = useSafeAreaInsets();
  const { width: winWidth, height: winHeight } = useWindowDimensions();

  const epTotal = Number(item.epTotal) || 0;
  const epCurrent = Number(item.epCurrent) || 0;
  const gamePct = Number(item.gamePercent) || 0;
  const comingSoon = item.status === 'coming_soon';
  const wantToBuy = !!item.wantToBuy && !comingSoon;
  const ytId = item.mediaUrl ? getYouTubeId(item.mediaUrl) : null;
  const progressWord = isManga ? 'Ch' : 'Ep';

  const finished = isMovie ? !!item.watched : isGame ? gamePct >= 100 : epTotal > 0 && epCurrent >= epTotal;
  const released = isEpisodic && !isManga && epTotal > 0 ? releasedEpisodeCount(item.airDate, epTotal) : null;
  const stillAiring = released != null && released < epTotal;

  // Poster source: uploaded image first, then the trailer's own thumbnail.
  const posterUri = item.image
    ? item.image
    : ytId
    ? `https://img.youtube.com/vi/${ytId}/${useMaxRes ? 'maxresdefault' : 'hqdefault'}.jpg`
    : null;

  // Progress bar: how far along, for anything that has a measurable total.
  let pct = null;
  let progressText = '';
  if (!comingSoon && !isMovie) {
    if (isGame) {
      if (gamePct > 0) {
        pct = gamePct;
        progressText = `${gamePct}%`;
      } else {
        progressText = 'Not played yet';
      }
    } else if (epTotal > 0) {
      pct = Math.min(100, Math.round((epCurrent / epTotal) * 100));
      progressText = `${progressWord} ${epCurrent}/${epTotal}`;
    } else if (epCurrent > 0) {
      progressText = `${progressWord} ${epCurrent} so far`;
    } else {
      progressText = 'Not started';
    }
  }

  const canStep = !comingSoon && !wantToBuy && !isMovie && !finished && (isGame || isEpisodic || isManga);
  const step = (delta) => (isGame ? onAdjustGamePercent(item, delta) : onAdjustEpisode(item, delta));

  const trackable = !comingSoon && (isGame || isEpisodic || isManga);
  const onRowPress = trackable ? onManageProgress : onEdit;

  // Right-hand "priority" badge - the part that used to live on its own tab.
  let badge = null;
  if (completion) {
    badge = (
      <View style={styles.priorityBadge}>
        <Text style={styles.priorityBadgeText}>{completion.remainingPercent}% left</Text>
        {completion.days ? <Text style={styles.priorityBadgeSub}>~{completion.days}d</Text> : null}
      </View>
    );
  }

  const playerHeight = Math.round(winWidth * (9 / 16));

  return (
    <View style={[styles.row, { borderLeftColor: color }]}>
      {/* Rank gutter - only present when the list is sorted by priority and
          this item has a real completion estimate. */}
      {rank != null ? (
        <View style={styles.rankCol}>
          <Text style={[styles.rankText, rank <= 3 && { color: GOLD }]}>{rank}</Text>
        </View>
      ) : null}

      <TouchableOpacity activeOpacity={0.85} onPress={() => posterUri && setImageOpen(true)} style={styles.posterWrap}>
        {posterUri ? (
          <Image
            source={{ uri: posterUri }}
            style={styles.poster}
            resizeMode="cover"
            onError={() => item.image || setUseMaxRes(false)}
          />
        ) : (
          <View style={[styles.poster, styles.posterPlaceholder, { backgroundColor: color }]}>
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
        onLongPress={onEdit}
        delayLongPress={400}
        android_ripple={{ color: 'rgba(151,206,76,0.08)' }}
      >
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          {badge}
        </View>

        <View style={styles.metaRow}>
          <View style={[styles.pill, { backgroundColor: color + '2A', borderColor: color + '55' }]}>
            <Text style={[styles.pillText, { color }]}>{label}</Text>
          </View>
          {comingSoon ? (
            <View style={[styles.pill, styles.pillSoon]}>
              <Text style={[styles.pillText, { color: '#bc9440' }]}>SOON</Text>
            </View>
          ) : wantToBuy ? (
            <View style={[styles.pill, { backgroundColor: '#6b8fc933', borderColor: '#6b8fc966' }]}>
              <Text style={[styles.pillText, { color: '#6b8fc9' }]}>WISHLIST</Text>
            </View>
          ) : stillAiring ? (
            <View style={[styles.pill, { backgroundColor: '#9a5c8f33', borderColor: '#9a5c8f66' }]}>
              <Text style={[styles.pillText, { color: '#c98bbd' }]}>AIRING</Text>
            </View>
          ) : null}
        </View>

        {/* Status line */}
        {comingSoon ? (
          <Text style={styles.statusLine}>📅 {formatCountdown(item.releaseDate)}</Text>
        ) : wantToBuy ? (
          <Text style={styles.statusLine}>🛒 Released — don't own it yet</Text>
        ) : isMovie ? (
          <Text style={[styles.statusLine, finished && { color: '#4fb894' }]}>
            {finished ? '✓ Watched' : 'Not watched yet'}
          </Text>
        ) : (
          <>
            {pct != null ? (
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: color }]} />
              </View>
            ) : null}
            <Text style={[styles.statusLine, finished && { color: '#4fb894' }]}>
              {finished ? `✓ Finished · ${progressText}` : progressText}
              {released != null && !finished ? `  ·  📡 ${released}/${epTotal} out` : ''}
            </Text>
          </>
        )}

        {/* Actions: inline so nothing needs a second tap to reach */}
        <View style={styles.actionsRow}>
          {canStep ? (
            <>
              <TouchableOpacity style={[styles.stepBtn, { borderColor: color }]} onPress={() => step(-1)} hitSlop={6}>
                <Text style={[styles.stepBtnText, { color }]}>−1</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.stepBtn, { borderColor: color }]} onPress={() => step(1)} hitSlop={6}>
                <Text style={[styles.stepBtnText, { color }]}>+1</Text>
              </TouchableOpacity>
            </>
          ) : null}
          {isMovie && !comingSoon ? (
            <TouchableOpacity
              style={[styles.stepBtn, styles.wideBtn, { borderColor: color }]}
              onPress={() => onToggleWatched && onToggleWatched(item)}
              hitSlop={6}
            >
              <Text style={[styles.stepBtnText, { color }]}>{finished ? '↺ Unwatch' : '✓ Watched'}</Text>
            </TouchableOpacity>
          ) : null}
          {finished && onArchive && !isMovie ? (
            <TouchableOpacity style={[styles.stepBtn, styles.wideBtn, styles.archiveBtn]} onPress={() => onArchive(item)} hitSlop={6}>
              <Text style={styles.archiveBtnText}>🏁 Finish</Text>
            </TouchableOpacity>
          ) : null}
          {ytId && comingSoon ? (
            <TouchableOpacity style={[styles.stepBtn, styles.wideBtn, { borderColor: color }]} onPress={() => setTrailerOpen(true)} hitSlop={6}>
              <Text style={[styles.stepBtnText, { color }]}>▶ Trailer</Text>
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }} />
          <TouchableOpacity onPress={onEdit} hitSlop={8}>
            <Text style={styles.editLink}>✎</Text>
          </TouchableOpacity>
        </View>
      </Pressable>

      {/* Full-size image viewer */}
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

      {/* Trailer */}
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

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: CARD,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    borderLeftWidth: 4,
    padding: 10,
    marginBottom: 10,
  },
  rankCol: { width: 26, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
  rankText: { color: DIM, fontSize: 18, fontWeight: '800' },
  posterWrap: { marginRight: 12 },
  poster: { width: POSTER_W, height: POSTER_H, borderRadius: 10, backgroundColor: '#0b1411' },
  posterPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  posterLetter: { color: '#fff', fontSize: 34, fontWeight: '700' },
  playBadge: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  playBadgeText: { fontSize: 24, color: '#fff', textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6 },
  info: { flex: 1, justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { flex: 1, color: INK, fontSize: 16, fontWeight: '700', lineHeight: 20 },
  priorityBadge: {
    marginLeft: 8,
    backgroundColor: '#0b1411',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
  },
  priorityBadgeText: { color: GOLD, fontSize: 12, fontWeight: '800' },
  priorityBadgeSub: { color: DIM, fontSize: 10.5, fontWeight: '700', marginTop: 1 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, borderWidth: 1 },
  pillSoon: { backgroundColor: '#bc944033', borderColor: '#bc944066' },
  pillText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },
  barTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    marginTop: 8,
  },
  barFill: { height: '100%', borderRadius: 3 },
  statusLine: { color: DIM, fontSize: 12.5, fontWeight: '700', marginTop: 6 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  stepBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    minWidth: 46,
    alignItems: 'center',
  },
  wideBtn: { paddingHorizontal: 10 },
  stepBtnText: { fontSize: 13, fontWeight: '800' },
  archiveBtn: { borderColor: '#4fb894', backgroundColor: '#4fb89422' },
  archiveBtnText: { color: '#4fb894', fontSize: 12.5, fontWeight: '800' },
  editLink: { color: DIM, fontSize: 18, paddingHorizontal: 4 },
  lightbox: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  lightboxTitle: { color: INK, fontSize: 15, fontWeight: '700', marginTop: 10 },
  trailerModal: { flex: 1, backgroundColor: '#000' },
  trailerClose: { alignSelf: 'center', marginTop: 20, paddingHorizontal: 24, paddingVertical: 10 },
  trailerCloseText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
