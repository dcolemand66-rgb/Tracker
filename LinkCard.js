import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Modal,
  StyleSheet,
  Linking,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Card3D from './Card3D';
import { GOLD, INK, DIM, ROSE } from './theme';

const ACCENT = '#3f8f82';

// Descriptions fetched earlier were saved with HTML codes still in them
// ("practical &amp; easy"), so clean those up when showing text.
function clean(str) {
  return String(str || '')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[n]));
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (e) {
    return url;
  }
}

// A saved link as a 3D flip card. The front is the page's photo (or a
// colored cover with its name). Tap it and it flips to the back: title, link,
// description, notes, and a live preview of the page itself so you can look
// at it before leaving the app - plus Open, Edit and Delete.
export default function LinkCard({ link, onEdit, onDelete, onBackfillPreview, backfilling }) {
  return (
    <Card3D
      accent={ACCENT}
      front={() => <Front link={link} />}
      back={({ flip }) => (
        <Back
          link={link}
          flip={flip}
          onEdit={onEdit}
          onDelete={onDelete}
          onBackfillPreview={onBackfillPreview}
          backfilling={backfilling}
        />
      )}
    />
  );
}

function Front({ link }) {
  return (
    <View style={styles.media}>
      {link.image ? (
        <Image source={{ uri: link.image }} style={styles.mediaImg} />
      ) : (
        <LinearGradient colors={[ACCENT + '88', '#10201d']} style={[styles.mediaImg, styles.mediaEmpty]}>
          <Text style={{ fontSize: 46 }}>🌐</Text>
        </LinearGradient>
      )}
      <LinearGradient
        colors={['rgba(255,255,255,0.2)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.75, y: 0.55 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.88)']} style={styles.shade} pointerEvents="none" />
      <View style={styles.titleWrap} pointerEvents="none">
        <Text style={styles.title} numberOfLines={2}>{clean(link.title) || hostOf(link.url)}</Text>
        <Text style={styles.host} numberOfLines={1}>{hostOf(link.url)}</Text>
      </View>
    </View>
  );
}

function Back({ link, flip, onEdit, onDelete, onBackfillPreview, backfilling }) {
  const insets = useSafeAreaInsets();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [loading, setLoading] = useState(true);

  function openLink() {
    Linking.openURL(link.url).catch(() => Alert.alert("Couldn't open that link"));
  }

  return (
    <View style={styles.back}>
      <View style={styles.backHead}>
        <Text style={styles.backTitle} numberOfLines={2}>{clean(link.title) || hostOf(link.url)}</Text>
      </View>

      <TouchableOpacity onPress={openLink} style={styles.urlRow} activeOpacity={0.8}>
        <Text style={styles.url} numberOfLines={1}>{link.url}</Text>
        <Text style={styles.urlOpen}>Open ↗</Text>
      </TouchableOpacity>

      {link.description ? <Text style={styles.description}>{clean(link.description)}</Text> : null}
      {link.notes ? <Text style={styles.notes}>{clean(link.notes)}</Text> : null}

      {previewOpen ? (
        <View style={styles.preview}>
          <WebView
            source={{ uri: link.url }}
            style={{ flex: 1, backgroundColor: '#fff' }}
            onLoadEnd={() => setLoading(false)}
            nestedScrollEnabled
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
          />
          {loading ? (
            <View style={styles.previewLoading} pointerEvents="none">
              <ActivityIndicator color={GOLD} />
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.action, styles.actionPrimary]}
          onPress={() => {
            setLoading(true);
            setPreviewOpen((v) => !v);
          }}
        >
          <Text style={[styles.actionText, { color: '#0a1503' }]}>{previewOpen ? '✕ Hide preview' : '👁 Preview page'}</Text>
        </TouchableOpacity>
        {previewOpen ? (
          <TouchableOpacity style={styles.action} onPress={() => setFull(true)}>
            <Text style={styles.actionText}>⛶ Full screen</Text>
          </TouchableOpacity>
        ) : null}
        {!link.image && onBackfillPreview ? (
          backfilling ? (
            <ActivityIndicator color={GOLD} size="small" style={{ marginRight: 12 }} />
          ) : (
            <TouchableOpacity style={styles.action} onPress={() => onBackfillPreview(link)}>
              <Text style={styles.actionText}>Get photo</Text>
            </TouchableOpacity>
          )
        ) : null}
        {onEdit ? (
          <TouchableOpacity style={styles.action} onPress={() => onEdit(link)}>
            <Text style={styles.actionText}>✎ Edit</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={[styles.action, styles.actionDanger]} onPress={() => onDelete(link.id)}>
          <Text style={[styles.actionText, { color: ROSE }]}>Delete</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={full} animationType="slide" onRequestClose={() => setFull(false)}>
        <View style={[styles.fullScreen, { paddingTop: insets.top }]}>
          <View style={styles.fullBar}>
            <TouchableOpacity onPress={() => setFull(false)} style={styles.fullBtn}>
              <Text style={styles.fullBtnText}>✕ Close</Text>
            </TouchableOpacity>
            <Text style={styles.fullHost} numberOfLines={1}>{hostOf(link.url)}</Text>
            <TouchableOpacity onPress={openLink} style={styles.fullBtn}>
              <Text style={styles.fullBtnText}>Open ↗</Text>
            </TouchableOpacity>
          </View>
          <WebView
            source={{ uri: link.url }}
            style={{ flex: 1, backgroundColor: '#fff' }}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  media: { height: 170, backgroundColor: '#000' },
  mediaImg: { width: '100%', height: '100%' },
  mediaEmpty: { alignItems: 'center', justifyContent: 'center' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 110 },
  titleWrap: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  title: { color: '#fff', fontSize: 20, fontWeight: '800' },
  host: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 3 },
  flipHint: { position: 'absolute', top: 12, right: 14, color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800' },

  back: { padding: 16 },
  backHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  backTitle: { flex: 1, color: INK, fontSize: 20, fontWeight: '800', marginRight: 10 },
  flipBack: { color: GOLD, fontSize: 12, fontWeight: '800' },
  urlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  url: { color: GOLD, fontSize: 12, flex: 1, marginRight: 8 },
  urlOpen: { color: GOLD, fontSize: 12, fontWeight: '800' },
  description: { color: DIM, fontSize: 13, lineHeight: 19, marginBottom: 6 },
  notes: { color: DIM, fontSize: 13, fontStyle: 'italic', lineHeight: 19, marginBottom: 6 },

  preview: {
    height: 300,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    marginTop: 8,
    backgroundColor: '#fff',
  },
  previewLoading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(12,10,8,0.6)' },

  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 14 },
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

  fullScreen: { flex: 1, backgroundColor: '#070d0b' },
  fullBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10 },
  fullBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  fullBtnText: { color: GOLD, fontSize: 14, fontWeight: '800' },
  fullHost: { flex: 1, color: INK, fontSize: 13, textAlign: 'center', fontWeight: '700' },
});
