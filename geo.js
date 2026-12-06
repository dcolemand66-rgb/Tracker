import { useState, useCallback, useEffect, useRef } from 'react';

// GPS helpers shared by Dating, Places and Restaurants.
//
// expo-location is a native module, so it only exists in a build made
// after it was installed. Loading it inside try/catch means an older
// build still opens normally - location features just explain that a
// new build is needed instead of crashing the whole app.
let Location = null;
try {
  Location = require('expo-location');
} catch (e) {
  Location = null;
}

const NEED_BUILD =
  'Location needs a fresh build of the app (the GPS module was added after this build was made). Rebuild with EAS once and it will work.';

export function locationAvailable() {
  return !!Location;
}

export async function hasLocationPermission() {
  if (!Location) return false;
  try {
    const p = await Location.getForegroundPermissionsAsync();
    return p.status === 'granted';
  } catch (e) {
    return false;
  }
}

// Where the phone is right now: { lat, lng }.
export async function getCurrentCoords() {
  if (!Location) throw new Error(NEED_BUILD);
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') {
    throw new Error(
      'Location permission was not allowed. You can turn it on in Android Settings > Apps > Tracker > Permissions.'
    );
  }
  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

// Typed address -> { lat, lng }, or null when nothing matched.
async function geocodeViaNominatim(q) {
  const res = await fetch(
    'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q),
    { headers: { 'User-Agent': 'TrackerApp/1.0 (personal use)', Accept: 'application/json' } }
  );
  if (!res.ok) return null;
  const arr = await res.json();
  if (!arr || !arr.length) return null;
  const lat = parseFloat(arr[0].lat);
  const lng = parseFloat(arr[0].lon);
  return isNaN(lat) || isNaN(lng) ? null : { lat: lat, lng: lng };
}

// Tries the phone's geocoder first, then OpenStreetMap's, so an address that
// one of them can't find usually still gets pinned.
export async function geocodeAddress(address) {
  const q = (address || '').trim();
  if (!q) return null;
  if (Location) {
    try {
      const results = await Location.geocodeAsync(q);
      if (results && results.length > 0) {
        return { lat: results[0].latitude, lng: results[0].longitude };
      }
    } catch (e) {
      // fall through to the online lookup
    }
  }
  try {
    return await geocodeViaNominatim(q);
  } catch (e) {
    return null;
  }
}

// { lat, lng } -> a readable street address ('' when none is found).
export async function reverseGeocodeCoords(c) {
  if (!Location) throw new Error(NEED_BUILD);
  const results = await Location.reverseGeocodeAsync({ latitude: c.lat, longitude: c.lng });
  const r = results && results[0];
  if (!r) return '';
  const street = [r.streetNumber, r.street].filter(Boolean).join(' ') || r.name || '';
  return [street, r.city, r.region].filter(Boolean).join(', ');
}

export function hasPin(x) {
  return !!x && typeof x.lat === 'number' && typeof x.lng === 'number' && !isNaN(x.lat) && !isNaN(x.lng);
}

// Straight-line distance in miles (haversine).
export function distanceMiles(a, b) {
  const R = 3958.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(mi) {
  if (mi == null || isNaN(mi)) return '';
  if (mi < 0.1) return '< 0.1 mi';
  if (mi < 10) return mi.toFixed(1) + ' mi';
  return Math.round(mi) + ' mi';
}

// Google Maps turn-by-turn from wherever you are. Uses the exact pin when
// there is one, otherwise falls back to searching the typed address.
export function directionsUrl(item, fallbackText) {
  if (hasPin(item)) {
    return 'https://www.google.com/maps/dir/?api=1&destination=' + item.lat + ',' + item.lng;
  }
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(fallbackText || '');
}

// Current position as React state. With { auto: true } it fetches right
// away, but only if permission was already granted - it never pops a
// permission prompt just because a screen opened.
export function useMyLocation(options) {
  const auto = !!(options && options.auto);
  const [me, setMe] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | locating | ok | error
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Resolves to { coords } or { error } so callers can show a message.
  const refresh = useCallback(async () => {
    setStatus('locating');
    try {
      const coords = await getCurrentCoords();
      if (alive.current) {
        setMe(coords);
        setStatus('ok');
      }
      return { coords };
    } catch (e) {
      if (alive.current) setStatus('error');
      return { error: (e && e.message) || 'Could not get your location.' };
    }
  }, []);

  useEffect(() => {
    if (!auto) return;
    hasLocationPermission().then((granted) => {
      if (granted && alive.current) refresh();
    });
  }, [auto, refresh]);

  return { me, status, refresh };
}
