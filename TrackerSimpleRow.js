import React, { useState } from 'react';
import { Animated, View, Text, TouchableOpacity, Image, Modal, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { INK, DIM, BORDER, GOLD } from './theme';
import { releasedEpisodeCount, daysUntilRelease, daysUntilFinale } from './trackerMath';
import usePopOnIncrease from './usePop';

const MANGA_COLOR = '#d98a4e';

function countdown(releaseDate) {
  if (!releaseDate) return 'Date TBA';
  const days = daysUntilRelease(releaseDate);
  if (days == null) return releaseDate;
  if (days <= 0) return 'Out today';
  if (days === 1) return 'In 1 day';
  return `In ${days} days`;
}

// Simple list: flat, text-first rows. Small bordered thumbnail, a big
// readable title, one line of progress (the linked manga's progress sits
// right beside the anime's, so there's no switch to flip), and the
// percentage on the right. Tap = exact counter, long-press = edit.
function TrackerSimpleRow({
  item,
  linked,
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
}) {
  const [imageOpen, setImageOpen] = useState(false);
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const pop = usePopOnIncrease(
    (Number(item.epCurrent) || 0) + (Number(item.gamePercent) || 0) + (Number(linked && linked.epCurrent) || 0)
  );

  const epTotal = Number(item.epTotal) || 0;
  const epCur = Number(item.epCurrent) || 0;
  const gamePct = Number(item.gamePercent) || 0;
  const comingSoon = item.status === 'coming_soon';
  const wantToBuy = !!item.wantToBuy && !comingSoon;
  const unit = isManga ? 'Ch' : 'Ep';

  let progress = '';
  let pct = null;
  let right = '';
  if (comingSoon) {
    progress = `📅 ${countdown(item.releaseDate)}`;
    right = 'SOON';
  } else if (wantToBuy) {
    progress = '🛒 Not owned yet';
  } else if (isMovie) {
    progress = item.watched ? '✓ Watched' : 'Not watched yet';
    if (item.watched) right = '✓';
  } else if (isGame) {
    progress = gamePct > 0 ? `${gamePct}% complete` : 'Not played yet';
    pct = gamePct > 0 ? gamePct : null;
    if (gamePct > 0) right = `${gamePct}%`;
  } else if (epTotal > 0) {
    progress = `${unit} ${epCur}/${epTotal}`;
    pct = Math.min(100, Math.round((epCur / epTotal) * 100));
    right = epCur >= epTotal ? '✓' : `${pct}%`;
    const released = isEpisodic && !isManga ? releasedEpisodeCount(item.airDate, epTotal) : null;
    if (released != null && released < epTotal) progress += `  ·  ${released} aired`;
  } else {
    progress = epCur > 0 ? `${unit} ${epCur} so far` : 'Not started';
  }

  // Days until the last episode airs - only while the show is still airing
  // and you haven't finished it; nothing for completed anime.
  const finishedWatching = epTotal > 0 && epCur >= epTotal;
  const finaleDays =
    !comingSoon && isEpisodic && !isManga && !finishedWatching ? daysUntilFinale(item.airDate, epTotal) : null;

  let mangaLine = '';
  if (linked) {
    const lt = Number(linked.epTotal) || 0;
    const lc = Number(linked.epCurrent) || 0;
    mangaLine = lt > 0 ? `📖 Ch ${lc}/${lt}` : lc > 0 ? `📖 Ch ${lc} so far` : '📖 Not started';
  }

  const trackable = !comingSoon && !wantToBuy && !isMovie && (isGame || isEpisodic || isManga);
  const posterUri = item.image || null;

  return (
    <Animated.View style={{ transform: [{ scale: pop.scale }] }}>
    <Pressable
      style={styles.row}
      onPress={() => (trackable ? onManageProgress(item) : onEdit(item))}
      onLongPress={() => onEdit(item)}
      delayLongPress={400}
    >
      <Animated.Text
        pointerEvents="none"
        style={[styles.popText, { color: color, opacity: pop.floatOpacity, transform: [{ translateY: pop.floatY }] }]}
      >
        +{pop.delta} ✨
      </Animated.Text>
      {rank != null ? <Text style={[styles.rank, rank <= 3 && { color: GOLD }]}>{rank}</Text> : null}

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => posterUri && setImageOpen(true)}
        style={[styles.thumbFrame, { borderColor: color }]}
      >
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={styles.thumb} resizeMode="cover" />
        ) : (
          <View style={[styles.thumb, styles.thumbPlaceholder, { backgroundColor: color }]}>
            <Text style={styles.thumbLetter}>{(item.title || '?').charAt(0).toUpperCase()}</Text>
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.mid}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          <Text style={{ color }}>{label}</Text>
          {'  ·  '}
          {progress}
        </Text>
        {mangaLine ? (
          <Text style={[styles.sub, { color: MANGA_COLOR }]} numberOfLines={1}>
            {mangaLine}
          </Text>
        ) : null}
        {pct != null ? (
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: color }]} />
          </View>
        ) : null}
      </View>

      <View style={styles.rightCol}>
        {right ? <Text style={[styles.right, right === '✓' && { color: '#4fb894' }]}>{right}</Text> : null}
        {completion && !comingSoon ? <Text style={styles.rightSub}>{completion.remainingPercent}% left</Text> : null}
        {finaleDays != null ? (
          <Text style={[styles.rightSub, { color: '#c98bbd' }]}>
            {finaleDays === 0 ? 'finale today' : `${finaleDays}d to finale`}
          </Text>
        ) : null}
      </View>

      <Modal visible={imageOpen} transparent animationType="fade" onRequestClose={() => setImageOpen(false)}>
        <Pressable style={styles.lightbox} onPress={() => setImageOpen(false)}>
          {posterUri ? (
            <Image source={{ uri: posterUri }} style={{ width: winWidth - 24, height: winHeight * 0.8 }} resizeMode="contain" />
          ) : null}
          <Text style={styles.lightboxTitle}>{item.title}</Text>
        </Pressable>
      </Modal>
    </Pressable>
    </Animated.View>
  );
}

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

export default React.memo(TrackerSimpleRow, areEqual);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  popText: { position: 'absolute', top: 2, right: 4, fontSize: 14, fontWeight: '900', zIndex: 5 },
  rank: { width: 24, color: DIM, fontSize: 15, fontWeight: '800', textAlign: 'center', marginRight: 4 },
  thumbFrame: {
    width: 46,
    height: 66,
    borderWidth: 2,
    borderRadius: 8,
    overflow: 'hidden',
    marginRight: 12,
    backgroundColor: '#0b1411',
  },
  thumb: { width: 42, height: 62 },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  thumbLetter: { color: '#fff', fontSize: 20, fontWeight: '700' },
  mid: { flex: 1, justifyContent: 'center' },
  title: { color: INK, fontSize: 17, fontWeight: '700', lineHeight: 22 },
  sub: { color: DIM, fontSize: 13.5, fontWeight: '600', marginTop: 2 },
  barTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    marginTop: 6,
  },
  barFill: { height: '100%', borderRadius: 2 },
  rightCol: { alignItems: 'flex-end', marginLeft: 10, minWidth: 44 },
  right: { color: GOLD, fontSize: 17, fontWeight: '800' },
  rightSub: { color: DIM, fontSize: 11, fontWeight: '700', marginTop: 2 },
  lightbox: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  lightboxTitle: { color: INK, fontSize: 15, fontWeight: '700', marginTop: 10 },
});
