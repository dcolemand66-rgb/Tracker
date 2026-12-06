import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { GOLD, INK, DIM, CARD, BORDER } from './theme';
import { directionsUrl, formatDistance } from './geo';

// One map with every pinned date spot and restaurant on it. Drawn with
// Leaflet inside a WebView on a dark OpenStreetMap-based style, so it needs
// no API key. It does need an internet connection to load the map tiles.
function buildHtml(markers, me) {
  const data = JSON.stringify({ markers: markers, me: me || null }).replace(/</g, '\\u003c');
  return (
    '<!DOCTYPE html><html><head>' +
    '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0"/>' +
    '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css"/>' +
    '<style>html,body,#map{height:100%;margin:0;background:#070d0b}' +
    '.leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(.9) contrast(.95)}' +
    '.pinsvg{filter:drop-shadow(0 2px 2px rgba(0,0,0,.55))}</style>' +
    '</head><body><div id="map"></div>' +
    '<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>' +
    '<script>' +
    'var DATA = ' + data + ';' +
    'var map = L.map("map");' +
    'var osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",' +
    '{maxZoom:19,attribution:"&copy; OpenStreetMap contributors"}).addTo(map);' +
    'var tileErrors = 0, swapped = false;' +
    'osm.on("tileerror",function(){tileErrors++;if(tileErrors>=3&&!swapped){swapped=true;map.removeLayer(osm);' +
    'L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",' +
    '{maxZoom:19,attribution:"Tiles &copy; Esri"}).addTo(map);}});' +
    'var bounds = [];' +
    'function send(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}' +
    'DATA.markers.forEach(function(m){' +
    'var color = m.kind === "restaurant" ? "#e0733f" : "#d6578f";' +
    `var svg = "<svg class='pinsvg' xmlns='http://www.w3.org/2000/svg' width='22' height='30' viewBox='0 0 26 34'>" +
      "<path d='M13 1C6.4 1 1 6.2 1 12.6 1 21.5 13 33 13 33s12-11.5 12-20.4C25 6.2 19.6 1 13 1z' fill='" + color + "' stroke='#fff' stroke-width='2'/>" +
      "<circle cx='13' cy='12.6' r='4.6' fill='#fff'/></svg>";` +
    'var icon = L.divIcon({className:"",html:svg,iconSize:[22,30],iconAnchor:[11,30]});' +
    'L.marker([m.lat,m.lng],{icon:icon}).addTo(map).on("click",function(){send({type:"select",id:m.id,kind:m.kind});});' +
    'bounds.push([m.lat,m.lng]);});' +
    'if(DATA.me){L.circleMarker([DATA.me.lat,DATA.me.lng],{radius:8,color:"#fff",weight:2,fillColor:"#3b82f6",fillOpacity:1}).addTo(map);bounds.push([DATA.me.lat,DATA.me.lng]);}' +
    'if(bounds.length>1){map.fitBounds(bounds,{padding:[40,40],maxZoom:15});}' +
    'else if(bounds.length===1){map.setView(bounds[0],14);}' +
    'else{map.setView([39.5,-98.35],4);}' +
    '</script></body></html>'
  );
}

export default function PlacesMap({ markers, me, onOpen }) {
  const [selected, setSelected] = useState(null);
  const [failed, setFailed] = useState(false);

  function onMessage(e) {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg.type === 'select') {
        const m = markers.find((x) => x.id === msg.id && x.kind === msg.kind);
        if (m) setSelected(m);
      }
    } catch (err) {
      // ignore malformed messages
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <WebView
        originWhitelist={['*']}
        source={{ html: buildHtml(markers, me), baseUrl: 'https://tracker.local/' }}
        onMessage={onMessage}
        onError={() => setFailed(true)}
        onHttpError={() => setFailed(true)}
        javaScriptEnabled
        mixedContentMode="always"
        style={{ flex: 1, backgroundColor: '#070d0b' }}
      />
      {failed ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>The map could not load. Check your internet connection.</Text>
        </View>
      ) : null}
      {selected ? (
        <View style={styles.card}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardName} numberOfLines={1}>
              {selected.kind === 'restaurant' ? '🍽️ ' : '💕 '}
              {selected.name}
            </Text>
            {selected.sub ? (
              <Text style={styles.cardSub} numberOfLines={1}>{selected.sub}</Text>
            ) : null}
            {selected.dist != null ? (
              <Text style={styles.cardSub}>{formatDistance(selected.dist)} from you</Text>
            ) : null}
          </View>
          <TouchableOpacity style={styles.btnOutline} onPress={() => onOpen(selected)}>
            <Text style={styles.btnOutlineText}>Open</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btn} onPress={() => Linking.openURL(directionsUrl(selected, selected.sub))}>
            <Text style={styles.btnText}>Go</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: CARD, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: BORDER },
  noticeText: { color: INK, fontSize: 13 },
  card: {
    position: 'absolute', left: 12, right: 12, bottom: 16,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: CARD, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: BORDER,
  },
  cardName: { color: INK, fontSize: 15, fontWeight: '700' },
  cardSub: { color: DIM, fontSize: 12, marginTop: 2 },
  btn: { backgroundColor: GOLD, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  btnText: { color: '#0a1503', fontSize: 14, fontWeight: '800' },
  btnOutline: { borderWidth: 1, borderColor: GOLD, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  btnOutlineText: { color: GOLD, fontSize: 14, fontWeight: '700' },
});
