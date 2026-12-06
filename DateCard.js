import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Card3D from './Card3D';
import FavoriteItems from './FavoriteItems';
import {
  Chip,
  VideoPlayer,
  canPlayInApp,
  openStatus,
  hasAnyHours,
  daySpan,
  HOURS_DAYS,
  fmt12,
  parseSched,
  shortDate,
  formatPlaceDateTime,
  relativeDay,
  dishesOf,
  dishPrice,
} from './placeKit';
import { directionsUrl, distanceMiles, formatDistance, hasPin } from './geo';
import { GOLD, ROSE, INK, DIM, JADE_LIGHT } from './theme';

const PLACE_COLOR = '#d6578f';
const REST_COLOR = '#e0733f';

// One date spot (place or restaurant) as a 3D card. The front is the photo,
// name and the at-a-glance facts. Tap it and it flips to the back: the video
// (places) or dishes (restaurants), plus address, hours, notes and actions.
//
// Handlers are all optional - a button only shows if its handler is passed.
export default function DateCard(props) {
  const { kind, startFlipped } = props;
  const isRest = kind === 'restaurant';
  const accent = isRest ? REST_COLOR : PLACE_COLOR;
  return (
    <Card3D
      accent={accent}
      startFlipped={startFlipped}
      front={() => <Front {...props} accent={accent} />}
      back={({ flip, ready }) =>
        isRest ? (
          <RestaurantBack {...props} flip={flip} />
        ) : (
          <PlaceBack {...props} flip={flip} ready={ready} />
        )
      }
    />
  );
}

function Stars({ n }) {
  return <Text style={{ color: GOLD }}>{'★'.repeat(n)}{'☆'.repeat(Math.max(0, 5 - n))}</Text>;
}

// ----------------------------------------------------------------------------
// Front
// ----------------------------------------------------------------------------
function Front({ kind, item, emoji, myLocation, accent, showKind }) {
  const isRest = kind === 'restaurant';
  const status = isRest ? null : openStatus(item);
  const sched = isRest ? null : parseSched(item.dateTime);
  const dist = myLocation && hasPin(item) ? formatDistance(distanceMiles(myLocation, item)) : '';
  const sub = isRest ? [item.cuisine, item.priceTier].filter(Boolean).join(' · ') : item.location || '';
  const icon = isRest ? '🍽️' : emoji || '💕';

  return (
    <View>
      <View style={styles.media}>
        {item.image ? (
          <Image source={{ uri: item.image }} style={styles.mediaImg} />
        ) : (
          <LinearGradient colors={[accent + '77', '#1a1215']} style={[styles.mediaImg, styles.mediaEmpty]}>
            <Text style={{ fontSize: 56 }}>{icon}</Text>
          </LinearGradient>
        )}
        {/* glossy sheen + bottom shade for the 3D look and readable text */}
        <LinearGradient
          colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.75, y: 0.55 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.9)']}
          style={styles.shade}
          pointerEvents="none"
        />
        <View style={styles.topRow} pointerEvents="none">
          {showKind ? (
            <View style={[styles.badge, { backgroundColor: accent }]}>
              <Text style={styles.badgeText}>{isRest ? '🍽️ Restaurant' : (emoji || '💕') + ' Place'}</Text>
            </View>
          ) : (
            <View />
          )}
          {!isRest && item.visited ? (
            <View style={[styles.badge, { backgroundColor: 'rgba(46,158,91,0.95)' }]}>
              <Text style={styles.badgeText}>✓ Visited</Text>
            </View>
          ) : isRest && item.rating > 0 ? (
            <View style={[styles.badge, { backgroundColor: 'rgba(0,0,0,0.65)' }]}>
              <Text style={styles.badgeText}>★ {item.rating}</Text>
            </View>
          ) : !isRest && item.cost ? (
            <View style={[styles.badge, { backgroundColor: 'rgba(0,0,0,0.65)' }]}>
              <Text style={styles.badgeText}>{item.cost}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.titleWrap} pointerEvents="none">
          <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
          {sub ? <Text style={styles.sub} numberOfLines={1}>{sub}</Text> : null}
        </View>
      </View>
      <View style={styles.foot}>
        <View style={styles.chipRow}>
          {status ? <Chip text={status.text} tone={status.open ? 'good' : 'bad'} /> : null}
          {sched ? <Chip text={'📅 ' + shortDate(sched)} tone="gold" /> : null}
          {dist ? <Chip text={'🧭 ' + dist} /> : null}
          {!isRest && item.videoUrl ? <Chip text="▶ Video" /> : null}
          {isRest && item.address ? <Chip text={'📍 ' + shortAddress(item.address)} /> : null}
        </View>
        {isRest ? <FavoriteItems restaurant={item} /> : null}
      </View>
    </View>
  );
}

function shortAddress(a) {
  const first = String(a).split(',')[0];
  return first.length > 26 ? first.slice(0, 25) + '…' : first;
}

// ----------------------------------------------------------------------------
// Shared bits for the backs
// ----------------------------------------------------------------------------
function BackHead({ title }) {
  return (
    <View style={styles.backHead}>
      <Text style={styles.backTitle} numberOfLines={2}>{title}</Text>
    </View>
  );
}

function Row({ icon, label, value, color, onPress, right }) {
  const body = (
    <View style={styles.row}>
      <Text style={styles.rowIcon}>{icon}</Text>
      <View style={{ flex: 1 }}>
        {label ? <Text style={styles.rowLabel}>{label}</Text> : null}
        <Text style={[styles.rowValue, color ? { color } : null]}>{value}</Text>
      </View>
      {right ? <Text style={styles.rowArrow}>{right}</Text> : null}
    </View>
  );
  return onPress ? (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress}>
      {body}
    </TouchableOpacity>
  ) : (
    body
  );
}

function Action({ label, onPress, primary, danger }) {
  return (
    <TouchableOpacity
      style={[styles.action, primary && styles.actionPrimary, danger && styles.actionDanger]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={[styles.actionText, primary && { color: '#0a1503' }, danger && { color: ROSE }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ----------------------------------------------------------------------------
// Back - place
// ----------------------------------------------------------------------------
function PlaceBack({ item, emoji, myLocation, flip, ready, cardWidth, onEdit, onToggleVisited }) {
  const { width } = useWindowDimensions();
  const w = cardWidth || Math.round(width - 34);
  const h = Math.round(w * (9 / 16));
  const [hoursOpen, setHoursOpen] = useState(false);
  const hasVideo = canPlayInApp(item.videoUrl);
  const status = openStatus(item);
  const sched = parseSched(item.dateTime);
  const dist = myLocation && hasPin(item) ? formatDistance(distanceMiles(myLocation, item)) : '';
  const todayKey = HOURS_DAYS[new Date().getDay()].key;
  const canNavigate = hasPin(item) || !!item.location;

  return (
    <View>
      {hasVideo ? (
        ready ? (
          <VideoPlayer key={item.videoUrl} url={item.videoUrl} autoplay={false} width={w} height={h} />
        ) : (
          <View style={[styles.videoHold, { width: w, height: h }]}>
            <ActivityIndicator color={GOLD} />
          </View>
        )
      ) : item.image ? (
        <Image source={{ uri: item.image }} style={{ width: w, height: Math.round(h * 0.8) }} />
      ) : null}

      <View style={styles.backBody}>
        <BackHead title={item.name} flip={flip} />

        <View style={styles.chipRow}>
          {status ? <Chip text={status.text} tone={status.open ? 'good' : 'bad'} /> : null}
          {item.visited ? <Chip text="✓ Visited" tone="good" /> : null}
          {item.cost ? <Chip text={'💵 ' + item.cost} tone="gold" /> : null}
          {dist ? <Chip text={'🧭 ' + dist + ' away'} /> : null}
        </View>

        {sched ? (
          <Row icon="📅" label={'Scheduled · ' + relativeDay(sched)} value={formatPlaceDateTime(item.dateTime)} />
        ) : null}
        {item.location ? (
          <Row
            icon="📍"
            label="Address"
            value={item.location}
            right="↗"
            onPress={() => Linking.openURL(directionsUrl(item, item.location))}
          />
        ) : null}
        {hasAnyHours(item) ? (
          <View>
            <Row
              icon="🕒"
              label="Hours"
              value={status ? status.text : 'See hours'}
              color={status ? (status.open ? JADE_LIGHT : ROSE) : null}
              right={hoursOpen ? '▴' : '▾'}
              onPress={() => setHoursOpen((v) => !v)}
            />
            {hoursOpen
              ? HOURS_DAYS.map((d) => {
                  const day = item.hours[d.key];
                  const sp = daySpan(day);
                  const text = day && day.closed ? 'Closed' : sp ? fmt12(sp.o) + ' – ' + fmt12(sp.c) : '—';
                  const today = d.key === todayKey;
                  return (
                    <View key={d.key} style={[styles.hoursRow, today && styles.hoursToday]}>
                      <Text style={[styles.hoursDay, today && { color: GOLD, fontWeight: '800' }]}>{d.label}</Text>
                      <Text style={[styles.hoursVal, today && { fontWeight: '800' }]}>{text}</Text>
                    </View>
                  );
                })
              : null}
          </View>
        ) : null}
        {item.notes ? <Row icon="📝" label="Notes" value={item.notes} /> : null}

        <View style={styles.actions}>
          {canNavigate ? (
            <Action primary label="🧭 Directions" onPress={() => Linking.openURL(directionsUrl(item, item.location))} />
          ) : null}
          {onToggleVisited ? (
            <Action label={item.visited ? 'Mark not visited' : '✓ Mark visited'} onPress={() => onToggleVisited(item)} />
          ) : null}
          {item.videoUrl ? <Action label="↗ Open video" onPress={() => Linking.openURL(item.videoUrl)} /> : null}
          {onEdit ? <Action label="✎ Edit" onPress={() => onEdit(item)} /> : null}
        </View>
      </View>
    </View>
  );
}

// ----------------------------------------------------------------------------
// Back - restaurant
// ----------------------------------------------------------------------------
function RestaurantBack({ item, myLocation, flip, onEdit, onAddDish, onEditDish, onToggleFavorite }) {
  const dishes = dishesOf(item);
  const dist = myLocation && hasPin(item) ? formatDistance(distanceMiles(myLocation, item)) : '';
  const canNavigate = hasPin(item) || !!item.address;

  return (
    <View style={styles.backBody}>
      <BackHead title={item.name} flip={flip} />
      <Text style={styles.restMeta}>
        {[item.cuisine, item.priceTier].filter(Boolean).join(' · ')}
        {item.rating > 0 ? '  ' : ''}
        {item.rating > 0 ? <Stars n={item.rating} /> : null}
        {dist ? '  ·  🧭 ' + dist : ''}
      </Text>

      <View style={styles.dishHead}>
        <Text style={styles.dishTitle}>Dishes</Text>
        <Text style={styles.dishCount}>{dishes.length}</Text>
        <View style={{ flex: 1 }} />
        {onAddDish ? (
          <TouchableOpacity onPress={() => onAddDish(item)} style={styles.addDish}>
            <Text style={styles.addDishText}>＋ Add dish</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {dishes.length === 0 ? (
        <Text style={styles.empty}>No dishes yet. Add what you ordered or want to try.</Text>
      ) : (
        dishes.map((d, i) => (
          <View key={d.id} style={[styles.dish, i > 0 && styles.dishDivider]}>
            <TouchableOpacity
              style={styles.dishMain}
              activeOpacity={0.7}
              onPress={onEditDish ? () => onEditDish(item, d) : undefined}
            >
              {d.image ? <Image source={{ uri: d.image }} style={styles.dishThumb} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.dishName} numberOfLines={2}>{d.name}</Text>
                {d.description ? <Text style={styles.dishDesc} numberOfLines={2}>{d.description}</Text> : null}
              </View>
              {dishPrice(d.price) ? <Text style={styles.dishPrice}>{dishPrice(d.price)}</Text> : null}
            </TouchableOpacity>
            {onToggleFavorite ? (
              <TouchableOpacity
                onPress={() => onToggleFavorite(item, d)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.dishStar}
              >
                <Text style={[styles.star, d.favorite && { color: GOLD }]}>{d.favorite ? '★' : '☆'}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ))
      )}

      <View style={{ height: 8 }} />
      {item.address ? (
        <Row
          icon="📍"
          label="Address"
          value={item.address}
          right="↗"
          onPress={() => Linking.openURL(directionsUrl(item, item.address))}
        />
      ) : null}
      {item.phone ? (
        <Row icon="📞" label="Phone" value={item.phone} right="↗" onPress={() => Linking.openURL('tel:' + item.phone)} />
      ) : null}
      {item.hours ? <Row icon="🕒" label="Hours" value={item.hours} /> : null}
      {item.notes ? <Row icon="📝" label="Notes" value={item.notes} /> : null}

      <View style={styles.actions}>
        {canNavigate ? (
          <Action primary label="🧭 Directions" onPress={() => Linking.openURL(directionsUrl(item, item.address))} />
        ) : null}
        {item.website ? <Action label="🔗 Website" onPress={() => Linking.openURL(item.website)} /> : null}
        {onEdit ? <Action label="✎ Edit" onPress={() => onEdit(item)} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  media: { height: 190, backgroundColor: '#000' },
  mediaImg: { width: '100%', height: '100%' },
  mediaEmpty: { alignItems: 'center', justifyContent: 'center' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  topRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  titleWrap: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  name: { color: '#fff', fontSize: 22, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.82)', fontSize: 13, marginTop: 3 },
  foot: { padding: 14, paddingBottom: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  flipHint: { color: DIM, fontSize: 11, fontWeight: '700', textAlign: 'right', marginTop: 4 },

  backBody: { padding: 16 },
  backHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  backTitle: { flex: 1, color: INK, fontSize: 22, fontWeight: '800', marginRight: 10 },
  flipBack: { color: GOLD, fontSize: 12, fontWeight: '800' },
  videoHold: { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  restMeta: { color: DIM, fontSize: 13, marginBottom: 12 },

  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  rowIcon: { fontSize: 20, width: 34 },
  rowLabel: { color: DIM, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  rowValue: { color: INK, fontSize: 14, fontWeight: '600', marginTop: 2, lineHeight: 20 },
  rowArrow: { color: GOLD, fontSize: 16, fontWeight: '800', marginLeft: 8 },
  hoursRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, paddingHorizontal: 10, marginLeft: 34, borderRadius: 8 },
  hoursToday: { backgroundColor: 'rgba(151,206,76,0.12)' },
  hoursDay: { color: DIM, fontSize: 13 },
  hoursVal: { color: INK, fontSize: 13 },

  actions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  action: {
    borderWidth: 1,
    borderColor: 'rgba(151,206,76,0.55)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 8,
    marginBottom: 8,
  },
  actionPrimary: { backgroundColor: GOLD, borderColor: GOLD },
  actionDanger: { borderColor: 'rgba(234,90,95,0.6)' },
  actionText: { color: GOLD, fontSize: 13, fontWeight: '800' },

  dishHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  dishTitle: { color: GOLD, fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  dishCount: { color: DIM, fontSize: 12, fontWeight: '800', marginLeft: 8 },
  addDish: { borderWidth: 1, borderColor: GOLD, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  addDishText: { color: GOLD, fontSize: 12, fontWeight: '800' },
  empty: { color: DIM, fontSize: 13, paddingVertical: 8 },
  dish: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  dishDivider: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  dishMain: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  dishThumb: { width: 44, height: 44, borderRadius: 10, marginRight: 12 },
  dishName: { color: INK, fontSize: 15, fontWeight: '700' },
  dishDesc: { color: DIM, fontSize: 12, marginTop: 2 },
  dishPrice: { color: DIM, fontSize: 13, fontWeight: '800', marginLeft: 10 },
  dishStar: { paddingLeft: 12 },
  star: { color: DIM, fontSize: 22 },
});
