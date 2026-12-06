import React, { useState } from 'react';
import { View, Text, Image, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import YoutubePlayer from 'react-native-youtube-iframe';
import { GOLD, ROSE, DIM, JADE_LIGHT } from './theme';

// Shared building blocks for date spots (Places, Restaurants, the Dating
// cards): 12-hour time helpers, open/closed status, scheduling text, the
// in-app video player, and the city/state helpers behind the location filter.

export const HOURS_DAYS = [
  { key: 'sun', label: 'Sunday' },
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
];

// ---------------------------------------------------------------------------
// Times. Hours are stored as 24-hour "HH:MM" strings, but everything you see
// and tap is 12-hour. toMinutes() is deliberately forgiving ("9:00 AM", "9am",
// "21:00") so hours that were typed in by hand - which is what produced the
// "NaN:undefined AM" rows - are read correctly instead of breaking.
// ---------------------------------------------------------------------------
export function toMinutes(t) {
  if (t == null) return null;
  const s = String(t).trim().toLowerCase();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(a|p)?\.?m?\.?$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const ap = m[3];
  if (min > 59 || h > 24) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    if (ap === 'p' && h !== 12) h += 12;
    if (ap === 'a' && h === 12) h = 0;
  } else if (h === 24) {
    h = 0;
  }
  return h * 60 + min;
}

export function minsTo24(mins) {
  return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
}

export function fmt12(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ':' + String(m).padStart(2, '0') + ' ' + period;
}

export function minsToDate(mins) {
  const d = new Date();
  d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  return d;
}

export function normalizeHours(hours) {
  if (!hours || typeof hours !== 'object') return null;
  const out = {};
  HOURS_DAYS.forEach((d) => {
    const day = hours[d.key];
    if (!day) return;
    const o = toMinutes(day.open);
    const c = toMinutes(day.close);
    out[d.key] = {
      open: o == null ? '' : minsTo24(o),
      close: c == null ? '' : minsTo24(c),
      closed: !!day.closed,
    };
  });
  return out;
}

export function daySpan(day) {
  if (!day || day.closed) return null;
  const o = toMinutes(day.open);
  const c = toMinutes(day.close);
  if (o == null || c == null) return null;
  return { o, c };
}

export function hasAnyHours(place) {
  if (!place.hours || typeof place.hours !== 'object') return false;
  return HOURS_DAYS.some((d) => {
    const day = place.hours[d.key];
    return day && (day.closed || daySpan(day));
  });
}

// { open: bool, text } like "Open · closes 9:00 PM" / "Closed · opens tomorrow 11:00 AM"
export function openStatus(place) {
  if (!hasAnyHours(place)) return null;
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const idx = now.getDay();
  const today = daySpan(place.hours[HOURS_DAYS[idx].key]);
  if (today) {
    const overnight = today.c <= today.o;
    const isOpen = overnight
      ? nowMins >= today.o || nowMins < today.c
      : nowMins >= today.o && nowMins < today.c;
    if (isOpen) return { open: true, text: 'Open · closes ' + fmt12(today.c) };
    if (nowMins < today.o) return { open: false, text: 'Closed · opens ' + fmt12(today.o) };
  }
  for (let i = 1; i <= 7; i++) {
    const d = HOURS_DAYS[(idx + i) % 7];
    const sp = daySpan(place.hours[d.key]);
    if (sp) {
      return { open: false, text: 'Closed · opens ' + (i === 1 ? 'tomorrow' : d.label) + ' ' + fmt12(sp.o) };
    }
  }
  return { open: false, text: 'Closed' };
}

// ---------------------------------------------------------------------------
// Scheduled date/time. Stored as a local "YYYY-MM-DDTHH:mm:00" string.
// ---------------------------------------------------------------------------
export function composeLocal(date, mins) {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const da = String(date.getDate()).padStart(2, '0');
  return y + '-' + mo + '-' + da + 'T' + minsTo24(mins) + ':00';
}

export function parseSched(val) {
  if (!val) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

export function shortDate(d) {
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatPlaceDateTime(val) {
  const d = parseSched(val);
  if (!d) return val || '';
  return shortDate(d) + ' at ' + fmt12(d.getHours() * 60 + d.getMinutes());
}

export function relativeDay(d) {
  const a = new Date();
  a.setHours(0, 0, 0, 0);
  const b = new Date(d);
  b.setHours(0, 0, 0, 0);
  const diff = Math.round((b - a) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1) return 'In ' + diff + ' days';
  if (diff === -1) return 'Yesterday';
  return Math.abs(diff) + ' days ago';
}

// Quick picks: tonight / tomorrow / the coming Saturday, all at 7 PM.
export function quickSchedule(kind) {
  const d = new Date();
  if (kind === 'tomorrow') d.setDate(d.getDate() + 1);
  if (kind === 'saturday') {
    const add = (6 - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + (add === 0 ? 7 : add));
  }
  return composeLocal(d, 19 * 60);
}

// ---------------------------------------------------------------------------
// Video
// ---------------------------------------------------------------------------
export function getYouTubeId(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace('www.', '');
    if (host === 'youtu.be') return u.pathname.slice(1);
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') return u.searchParams.get('v');
      if (u.pathname.startsWith('/embed/')) return u.pathname.split('/')[2];
      if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/')[2];
    }
  } catch (e) {
    // not a valid URL
  }
  return null;
}

export function isDirectVideoUrl(url) {
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url);
}

export function isFacebookUrl(url) {
  try {
    const host = new URL(url).hostname.replace('www.', '');
    return host === 'facebook.com' || host === 'm.facebook.com' || host === 'fb.watch';
  } catch (e) {
    return false;
  }
}

const PAGE_OPEN = '<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head><body style="margin:0;background:#000;">';
const IFRAME_STYLE = 'border:0;width:100%;height:100%;position:absolute;top:0;left:0;';

// Direct video files and Facebook videos play in a plain WebView page.
// (YouTube is handled by VideoPlayer below, with the same player library the
// Tracker uses.) Returns null for anything that can't be embedded.
export function getVideoEmbed(url, autoplay) {
  if (!url) return null;
  if (isDirectVideoUrl(url)) {
    return {
      baseUrl: undefined,
      html:
        PAGE_OPEN +
        '<video src="' + String(url).replace(/"/g, '&quot;') + '" controls playsinline preload="metadata" ' +
        (autoplay ? 'autoplay ' : '') +
        'style="width:100%;height:100%;"></video></body></html>',
    };
  }
  if (isFacebookUrl(url)) {
    return {
      baseUrl: 'https://www.facebook.com',
      html:
        PAGE_OPEN +
        '<iframe style="' + IFRAME_STYLE + '" src="https://www.facebook.com/plugins/video.php?href=' +
        encodeURIComponent(url) + '&show_text=false&autoplay=' + (autoplay ? 'true' : 'false') +
        '" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe></body></html>',
    };
  }
  return null;
}

export function canPlayInApp(url) {
  return !!url && (!!getYouTubeId(url) || !!getVideoEmbed(url, false));
}

// YouTube plays through react-native-youtube-iframe, exactly like trailers do
// in the Tracker (hand-rolled embeds kept failing with error 152 on Android).
// If a video still can't play, it falls back to a thumbnail that opens it in
// the YouTube app.
export function VideoPlayer({ url, autoplay, width, height }) {
  const [failed, setFailed] = useState(false);
  const ytId = getYouTubeId(url);

  if (ytId) {
    if (failed) {
      return (
        <TouchableOpacity
          style={[{ width, height }, kitStyles.thumbWrap]}
          activeOpacity={0.9}
          onPress={() => Linking.openURL(url)}
        >
          <Image source={{ uri: 'https://i.ytimg.com/vi/' + ytId + '/hqdefault.jpg' }} style={kitStyles.thumbImg} />
          <View style={kitStyles.thumbShade} />
          <View style={kitStyles.playCircle}>
            <Text style={kitStyles.playGlyph}>▶</Text>
          </View>
          <Text style={kitStyles.thumbNote}>Open in YouTube</Text>
        </TouchableOpacity>
      );
    }
    return (
      <View style={{ width, height, backgroundColor: '#000' }}>
        <YoutubePlayer
          height={height}
          width={width}
          videoId={ytId}
          play={!!autoplay}
          onError={() => setFailed(true)}
          webViewProps={{ allowsInlineMediaPlayback: true, mediaPlaybackRequiresUserAction: false }}
        />
      </View>
    );
  }

  const embed = getVideoEmbed(url, autoplay);
  if (!embed) return null;
  return (
    <WebView
      style={{ width, height, backgroundColor: '#000' }}
      originWhitelist={['*']}
      source={embed.baseUrl ? { html: embed.html, baseUrl: embed.baseUrl } : { html: embed.html }}
      allowsFullscreenVideo
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={!autoplay}
      javaScriptEnabled
      domStorageEnabled
      scrollEnabled={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
    />
  );
}

export function Chip({ text, tone }) {
  const c = tone === 'good' ? JADE_LIGHT : tone === 'bad' ? ROSE : tone === 'gold' ? GOLD : DIM;
  return (
    <View style={[kitStyles.chip, { borderColor: c + '66' }]}>
      <Text style={[kitStyles.chipText, { color: c }]}>{text}</Text>
    </View>
  );
}


// ---------------------------------------------------------------------------
// Location filter (city / state) - read from the saved address text.
// ---------------------------------------------------------------------------
const COUNTRY_WORDS = ['usa', 'us', 'u.s.a.', 'united states', 'united states of america'];

function titleCase(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

// "Bridgeland Treehouse, Cypress, TX 77433" -> { city: 'Cypress', state: 'TX' }
export function parseCityState(address) {
  const a = String(address || '').replace(/\s+/g, ' ').trim();
  if (!a) return { city: '', state: '' };
  const parts = a.split(',').map((p) => p.trim()).filter(Boolean);
  while (parts.length > 1 && COUNTRY_WORDS.indexOf(parts[parts.length - 1].toLowerCase()) !== -1) {
    parts.pop();
  }
  if (parts.length < 2) return { city: '', state: '' };
  const last = parts[parts.length - 1];
  const us = /^([A-Za-z]{2})(?:\s+\d{5}(?:-\d{4})?)?$/.exec(last);
  if (us) return { city: titleCase(parts[parts.length - 2]), state: us[1].toUpperCase() };
  // Outside the US: "City, Country" (a trailing postcode is dropped).
  const region = last.replace(/\s+[A-Z0-9][A-Z0-9 -]{2,}$/, '').trim();
  const city = titleCase(parts[parts.length - 2]).replace(/\s+\d[\d -]{2,}$/, '');
  return { city: city, state: titleCase(region) };
}

export function addressOf(kind, item) {
  return kind === 'restaurant' ? item.address || '' : item.location || '';
}

// filter = { state: '', city: '' } (both empty means "everywhere")
export function matchesLocation(kind, item, filter) {
  if (!filter || (!filter.state && !filter.city)) return true;
  const loc = parseCityState(addressOf(kind, item));
  if (filter.state && loc.state !== filter.state) return false;
  if (filter.city && loc.city !== filter.city) return false;
  return true;
}

// -> [{ state, count, cities: [{ city, count }] }] biggest first
export function locationOptions(entries) {
  const byState = {};
  entries.forEach(({ kind, item }) => {
    const loc = parseCityState(addressOf(kind, item));
    if (!loc.state && !loc.city) return;
    const st = loc.state || 'Other';
    if (!byState[st]) byState[st] = { state: st, count: 0, cities: {} };
    byState[st].count++;
    if (loc.city) byState[st].cities[loc.city] = (byState[st].cities[loc.city] || 0) + 1;
  });
  return Object.keys(byState)
    .map((k) => ({
      state: byState[k].state,
      count: byState[k].count,
      cities: Object.keys(byState[k].cities)
        .map((c) => ({ city: c, count: byState[k].cities[c] }))
        .sort((x, y) => y.count - x.count || x.city.localeCompare(y.city)),
    }))
    .sort((x, y) => y.count - x.count || x.state.localeCompare(y.state));
}

export function filterLabel(filter) {
  if (!filter || (!filter.state && !filter.city)) return 'All locations';
  if (filter.city && filter.state) return filter.city + ', ' + filter.state;
  return filter.city || filter.state;
}

// ---------------------------------------------------------------------------
// Restaurant dishes. Restaurants used to hold a full categorized menu; now it
// is just the dishes. Anything saved in the old menu is carried over as dishes
// (read from `menu` until the restaurant is next edited).
// ---------------------------------------------------------------------------
export function dishesOf(restaurant) {
  if (!restaurant) return [];
  if (Array.isArray(restaurant.dishes)) return restaurant.dishes;
  const out = [];
  (restaurant.menu || []).forEach((c) => (c.items || []).forEach((it) => out.push(it)));
  return out;
}

export function dishPrice(p) {
  if (p == null || p === '') return '';
  const n = Number(p);
  return isNaN(n) ? '' : '$' + n.toFixed(2);
}

const kitStyles = StyleSheet.create({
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
  chip: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 8,
    marginBottom: 8,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
});
