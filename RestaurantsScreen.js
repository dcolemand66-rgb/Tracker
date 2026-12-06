import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { pickCompressedImage } from './imagePicker';
import { fetchProductFromUrl } from './buylistImport';
import { shared, GOLD, ROSE, INK, DIM, CARD, BORDER } from './theme';
import PinLocation from './PinLocation';
import DateCard from './DateCard';
import { dishesOf, matchesLocation, filterLabel } from './placeKit';

const CUISINES = [
  'American', 'Italian', 'Mexican', 'Chinese', 'Japanese', 'Thai', 'Indian',
  'Mediterranean', 'BBQ', 'Seafood', 'Pizza', 'Burgers', 'Breakfast', 'Bakery',
  'Vegan', 'Fast Food', 'Other',
];
const PRICE_TIERS = ['$', '$$', '$$$', '$$$$'];

function makeId(prefix) {
  return prefix + Date.now() + Math.random().toString(36).slice(2, 8);
}

function emptyRestaurantDraft() {
  return {
    name: '',
    cuisine: CUISINES[0],
    address: '',
    phone: '',
    hours: '',
    website: '',
    image: null,
    rating: 0,
    priceTier: '$$',
    notes: '',
    lat: null,
    lng: null,
  };
}

function emptyDishDraft() {
  return { name: '', description: '', price: '', image: null };
}

// Restaurants are just the place and the dishes - what you ordered, what you
// liked, what you want to try. (The old full menu with categories and menu
// import is gone; anything saved in it now shows up as dishes.)
//
// Extra props the combined Dating screen passes in:
//   openId       show this restaurant's card (flipped) in a pop-up
//   editId       open this restaurant's editor
//   dishTarget   { id, dishId?, add? } open that restaurant's dish editor
//   locationFilter  { state, city } only show restaurants there
export default function RestaurantsScreen({
  restaurants,
  setRestaurants,
  myLocation,
  hideTitle,
  openId,
  onOpened,
  editId,
  dishTarget,
  locationFilter,
}) {
  const list = restaurants || [];
  const shown = list.filter((r) => matchesLocation('restaurant', r, locationFilter));

  const [previewId, setPreviewId] = useState(null);
  const [restaurantModalOpen, setRestaurantModalOpen] = useState(false);
  const [editingRestaurantId, setEditingRestaurantId] = useState(null);
  const [restaurantDraft, setRestaurantDraft] = useState(emptyRestaurantDraft());
  const [fetchLoading, setFetchLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [dishRestId, setDishRestId] = useState(null);
  const [editingDishId, setEditingDishId] = useState(null);
  const [dishDraft, setDishDraft] = useState(emptyDishDraft());

  // Requests from the Dating screen (map "Open", "Edit" on an All-tab card...)
  useEffect(() => {
    if (openId) {
      setPreviewId(openId);
      if (onOpened) onOpened();
    }
  }, [openId, onOpened]);

  useEffect(() => {
    if (editId) {
      const r = list.find((x) => x.id === editId);
      if (r) openEditRestaurant(r);
      if (onOpened) onOpened();
    }
  }, [editId]);

  useEffect(() => {
    if (dishTarget && dishTarget.id) {
      const r = list.find((x) => x.id === dishTarget.id);
      if (r) {
        if (dishTarget.add) openAddDish(r);
        else {
          const d = dishesOf(r).find((x) => x.id === dishTarget.dishId);
          if (d) openEditDish(r, d);
        }
      }
      if (onOpened) onOpened();
    }
  }, [dishTarget]);

  async function autoFillFromWebsite() {
    const url = restaurantDraft.website.trim();
    if (!url) {
      Alert.alert('Link required', 'Paste the restaurant\'s website first.');
      return;
    }
    setFetchLoading(true);
    setFetchError('');
    try {
      // Same fetch used for Buylist product links - most restaurant homepages
      // carry the same og:title/og:image metadata a product page does.
      const result = await fetchProductFromUrl(url);
      setRestaurantDraft((d) => ({
        ...d,
        name: result.title || d.name,
        image: result.image || d.image,
      }));
    } catch (e) {
      setFetchError(e && e.message ? e.message : 'Could not fetch that page.');
    } finally {
      setFetchLoading(false);
    }
  }

  function openAddRestaurant() {
    setEditingRestaurantId(null);
    setRestaurantDraft(emptyRestaurantDraft());
    setFetchError('');
    setRestaurantModalOpen(true);
  }
  function openEditRestaurant(r) {
    setEditingRestaurantId(r.id);
    setRestaurantDraft({
      name: r.name || '',
      cuisine: r.cuisine || CUISINES[0],
      address: r.address || '',
      phone: r.phone || '',
      hours: r.hours || '',
      website: r.website || '',
      image: r.image || null,
      rating: r.rating || 0,
      priceTier: r.priceTier || '$$',
      notes: r.notes || '',
      lat: typeof r.lat === 'number' ? r.lat : null,
      lng: typeof r.lng === 'number' ? r.lng : null,
    });
    setFetchError('');
    setRestaurantModalOpen(true);
  }
  async function pickRestaurantImage() {
    const result = await pickCompressedImage();
    if (result.error === 'permission') {
      Alert.alert('Permission needed', 'Photo library access is required.');
      return;
    }
    if (result.uri) {
      setRestaurantDraft((d) => ({ ...d, image: result.uri }));
    }
  }
  function saveRestaurant() {
    const name = restaurantDraft.name.trim();
    if (!name) {
      Alert.alert('Name required', 'Give this restaurant a name.');
      return;
    }
    if (editingRestaurantId) {
      setRestaurants((prev) =>
        prev.map((r) => (r.id === editingRestaurantId ? { ...r, ...restaurantDraft, name } : r))
      );
    } else {
      setRestaurants((prev) => [
        ...(prev || []),
        { id: makeId('rest'), ...restaurantDraft, name, dishes: [], addedAt: Date.now() },
      ]);
    }
    setRestaurantModalOpen(false);
  }
  function deleteRestaurant(id) {
    Alert.alert('Delete restaurant?', 'This removes its dishes too. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setRestaurants((prev) => prev.filter((r) => r.id !== id));
          setRestaurantModalOpen(false);
          setPreviewId(null);
        },
      },
    ]);
  }

  // ---- dishes ----
  function updateDishes(restId, fn) {
    setRestaurants((prev) =>
      (prev || []).map((r) => (r.id === restId ? { ...r, dishes: fn(dishesOf(r)) } : r))
    );
  }
  function openAddDish(r) {
    setDishRestId(r.id);
    setEditingDishId(null);
    setDishDraft(emptyDishDraft());
    setDishModalOpen(true);
  }
  function openEditDish(r, d) {
    setDishRestId(r.id);
    setEditingDishId(d.id);
    setDishDraft({
      name: d.name || '',
      description: d.description || '',
      price: d.price != null ? String(d.price) : '',
      image: d.image || null,
    });
    setDishModalOpen(true);
  }
  async function pickDishImage() {
    const result = await pickCompressedImage();
    if (result.error === 'permission') {
      Alert.alert('Permission needed', 'Photo library access is required.');
      return;
    }
    if (result.uri) {
      setDishDraft((d) => ({ ...d, image: result.uri }));
    }
  }
  function saveDish() {
    const name = dishDraft.name.trim();
    if (!name) {
      Alert.alert('Name required', 'What is the dish called?');
      return;
    }
    const price = dishDraft.price.trim() === '' ? null : parseFloat(dishDraft.price);
    const fields = { name, description: dishDraft.description.trim(), price, image: dishDraft.image };
    updateDishes(dishRestId, (ds) =>
      editingDishId
        ? ds.map((d) => (d.id === editingDishId ? { ...d, ...fields } : d))
        : [...ds, { id: makeId('dish'), favorite: true, ...fields }]
    );
    setDishModalOpen(false);
  }
  function deleteDish() {
    Alert.alert('Delete this dish?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          updateDishes(dishRestId, (ds) => ds.filter((d) => d.id !== editingDishId));
          setDishModalOpen(false);
        },
      },
    ]);
  }
  function toggleFavorite(r, d) {
    updateDishes(r.id, (ds) => ds.map((x) => (x.id === d.id ? { ...x, favorite: !x.favorite } : x)));
  }

  function renderCard(r, extra) {
    return (
      <DateCard
        key={r.id}
        kind="restaurant"
        item={r}
        myLocation={myLocation}
        onEdit={openEditRestaurant}
        onAddDish={openAddDish}
        onEditDish={openEditDish}
        onToggleFavorite={toggleFavorite}
        {...extra}
      />
    );
  }

  function renderRestaurantModal() {
    return (
      <Modal
        visible={restaurantModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setRestaurantModalOpen(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>
                {editingRestaurantId ? 'Edit Restaurant' : 'Add Restaurant'}
              </Text>

              <TouchableOpacity style={styles.photoBtn} onPress={pickRestaurantImage}>
                {restaurantDraft.image ? (
                  <Image source={{ uri: restaurantDraft.image }} style={styles.photoPreview} />
                ) : (
                  <Text style={styles.photoBtnText}>Add Photo</Text>
                )}
              </TouchableOpacity>

              <Text style={styles.label}>Website (optional)</Text>
              <TextInput
                style={styles.input}
                value={restaurantDraft.website}
                onChangeText={(v) => setRestaurantDraft((d) => ({ ...d, website: v }))}
                placeholder="https://..."
                placeholderTextColor="#9aa5b1"
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={[styles.chip, { alignSelf: 'flex-start', marginTop: 8, marginBottom: 4 }]}
                onPress={autoFillFromWebsite}
                disabled={fetchLoading}
              >
                <Text style={[styles.chipText, { color: GOLD, fontWeight: '700' }]}>
                  {fetchLoading ? 'Fetching...' : 'Auto-fill Name/Photo from Link'}
                </Text>
              </TouchableOpacity>
              {fetchError ? (
                <Text style={{ color: ROSE, fontSize: 12, marginBottom: 6 }}>{fetchError}</Text>
              ) : null}

              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={restaurantDraft.name}
                onChangeText={(v) => setRestaurantDraft((d) => ({ ...d, name: v }))}
                placeholder="What is it?"
                placeholderTextColor="#9aa5b1"
              />

              <Text style={styles.label}>Cuisine</Text>
              <View style={styles.chipRow}>
                {CUISINES.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[styles.chip, restaurantDraft.cuisine === c && styles.chipSel]}
                    onPress={() => setRestaurantDraft((d) => ({ ...d, cuisine: c }))}
                  >
                    <Text style={[styles.chipText, restaurantDraft.cuisine === c && styles.chipTextSel]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Price</Text>
              <View style={styles.chipRow}>
                {PRICE_TIERS.map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.chip, restaurantDraft.priceTier === p && styles.chipSel]}
                    onPress={() => setRestaurantDraft((d) => ({ ...d, priceTier: p }))}
                  >
                    <Text style={[styles.chipText, restaurantDraft.priceTier === p && styles.chipTextSel]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Your Rating</Text>
              <View style={{ flexDirection: 'row', marginBottom: 4 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <TouchableOpacity
                    key={n}
                    onPress={() => setRestaurantDraft((d) => ({ ...d, rating: d.rating === n ? 0 : n }))}
                  >
                    <Text style={{ fontSize: 28, color: n <= restaurantDraft.rating ? GOLD : '#3a3226', marginRight: 4 }}>
                      ★
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Address (optional)</Text>
              <TextInput
                style={styles.input}
                value={restaurantDraft.address}
                onChangeText={(v) => setRestaurantDraft((d) => ({ ...d, address: v }))}
                placeholder="Address"
                placeholderTextColor="#9aa5b1"
              />
              <PinLocation
                value={restaurantDraft}
                address={restaurantDraft.address}
                onChange={(p) =>
                  setRestaurantDraft((d) => ({
                    ...d,
                    lat: p.lat,
                    lng: p.lng,
                    address: !d.address && p.foundAddress ? p.foundAddress : d.address,
                  }))
                }
              />

              <Text style={styles.label}>Phone (optional)</Text>
              <TextInput
                style={styles.input}
                value={restaurantDraft.phone}
                onChangeText={(v) => setRestaurantDraft((d) => ({ ...d, phone: v }))}
                placeholder="Phone number"
                placeholderTextColor="#9aa5b1"
                keyboardType="phone-pad"
              />

              <Text style={styles.label}>Hours (optional)</Text>
              <TextInput
                style={styles.input}
                value={restaurantDraft.hours}
                onChangeText={(v) => setRestaurantDraft((d) => ({ ...d, hours: v }))}
                placeholder="e.g. Mon-Sat 11am-9pm"
                placeholderTextColor="#9aa5b1"
              />

              <Text style={styles.label}>Notes (optional)</Text>
              <TextInput
                style={[styles.input, { height: 70 }]}
                value={restaurantDraft.notes}
                onChangeText={(v) => setRestaurantDraft((d) => ({ ...d, notes: v }))}
                placeholder="What to order, parking tips, anything worth remembering"
                placeholderTextColor="#9aa5b1"
                multiline
              />

              <TouchableOpacity style={styles.saveBtn} onPress={saveRestaurant}>
                <Text style={styles.saveBtnText}>{editingRestaurantId ? 'Save Changes' : 'Add Restaurant'}</Text>
              </TouchableOpacity>
              {editingRestaurantId ? (
                <TouchableOpacity
                  style={styles.deleteRestaurantBtn}
                  onPress={() => deleteRestaurant(editingRestaurantId)}
                >
                  <Text style={styles.deleteRestaurantText}>Delete Restaurant</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setRestaurantModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  function renderDishModal() {
    return (
      <Modal visible={dishModalOpen} animationType="slide" transparent onRequestClose={() => setDishModalOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.sheetTitle}>{editingDishId ? 'Edit Dish' : 'Add Dish'}</Text>

              <TouchableOpacity style={styles.photoBtn} onPress={pickDishImage}>
                {dishDraft.image ? (
                  <Image source={{ uri: dishDraft.image }} style={styles.photoPreview} />
                ) : (
                  <Text style={styles.photoBtnText}>Add Photo (optional)</Text>
                )}
              </TouchableOpacity>

              <Text style={styles.label}>Dish</Text>
              <TextInput
                style={styles.input}
                value={dishDraft.name}
                onChangeText={(v) => setDishDraft((d) => ({ ...d, name: v }))}
                placeholder="What is it called?"
                placeholderTextColor="#9aa5b1"
              />

              <Text style={styles.label}>Notes (optional)</Text>
              <TextInput
                style={[styles.input, { height: 60 }]}
                value={dishDraft.description}
                onChangeText={(v) => setDishDraft((d) => ({ ...d, description: v }))}
                placeholder="What's in it, how it tasted"
                placeholderTextColor="#9aa5b1"
                multiline
              />

              <Text style={styles.label}>Price (optional)</Text>
              <TextInput
                style={styles.input}
                value={dishDraft.price}
                onChangeText={(v) => setDishDraft((d) => ({ ...d, price: v.replace(/[^0-9.]/g, '') }))}
                placeholder="0.00"
                placeholderTextColor="#9aa5b1"
                keyboardType="decimal-pad"
              />

              <TouchableOpacity style={styles.saveBtn} onPress={saveDish}>
                <Text style={styles.saveBtnText}>{editingDishId ? 'Save Changes' : 'Add Dish'}</Text>
              </TouchableOpacity>
              {editingDishId ? (
                <TouchableOpacity style={styles.deleteRestaurantBtn} onPress={deleteDish}>
                  <Text style={styles.deleteRestaurantText}>Delete Dish</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setDishModalOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  const previewItem = list.find((r) => r.id === previewId) || null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.listBody} showsVerticalScrollIndicator={false}>
        {hideTitle ? null : (
          <>
            <Text style={shared.h1}>Restaurants</Text>
            <Text style={[shared.tagline, { marginBottom: 14 }]}>The places you've eaten and the dishes worth ordering.</Text>
          </>
        )}

        {list.length === 0 ? (
          <TouchableOpacity style={styles.emptyCard} onPress={openAddRestaurant} activeOpacity={0.85}>
            <Text style={styles.emptyEmoji}>🍽️</Text>
            <Text style={styles.emptyTitle}>No restaurants yet</Text>
            <Text style={styles.emptyText}>Tap to add one, then add the dishes you tried.</Text>
          </TouchableOpacity>
        ) : shown.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nothing in {filterLabel(locationFilter)}</Text>
            <Text style={styles.emptyText}>Change the location filter to see your other restaurants.</Text>
          </View>
        ) : (
          shown.map((r) => renderCard(r))
        )}
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={openAddRestaurant}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* A single card in a pop-up, already flipped - used by the map's "Open" */}
      <Modal visible={!!previewItem} animationType="fade" transparent onRequestClose={() => setPreviewId(null)}>
        <View style={styles.previewOverlay}>
          <ScrollView contentContainerStyle={styles.previewBody} showsVerticalScrollIndicator={false}>
            {previewItem ? renderCard(previewItem, { startFlipped: true }) : null}
            <TouchableOpacity style={styles.previewClose} onPress={() => setPreviewId(null)}>
              <Text style={styles.previewCloseText}>Close</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>

      {renderRestaurantModal()}
      {renderDishModal()}
    </View>
  );
}

const styles = StyleSheet.create({
  listBody: { padding: 16, paddingBottom: 140 },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 20,
    padding: 32,
    borderWidth: 1,
    borderColor: BORDER,
    borderStyle: 'dashed',
  },
  emptyEmoji: { fontSize: 44, marginBottom: 10 },
  emptyTitle: { color: INK, fontSize: 18, fontWeight: '800', marginBottom: 6, textAlign: 'center' },
  emptyText: { color: DIM, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 90,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: GOLD,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  fabText: { color: '#0a1503', fontSize: 30, fontWeight: '500', marginTop: -2 },
  previewOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', justifyContent: 'center' },
  previewBody: { padding: 16, paddingTop: 60, paddingBottom: 40 },
  previewClose: { alignItems: 'center', paddingVertical: 14 },
  previewCloseText: { color: INK, fontSize: 15, fontWeight: '800' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#070d0b', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '88%' },
  sheetTitle: { color: INK, fontSize: 18, fontWeight: '700', marginBottom: 14 },
  label: { color: DIM, fontSize: 12, fontWeight: '600', marginTop: 10, marginBottom: 6 },
  input: {
    backgroundColor: '#0b1411',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: INK,
    borderWidth: 1,
    borderColor: BORDER,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#0b1411',
    borderWidth: 1,
    borderColor: BORDER,
  },
  chipSel: { backgroundColor: GOLD, borderColor: GOLD },
  chipText: { color: DIM, fontSize: 13 },
  chipTextSel: { color: '#0a1503', fontWeight: '700' },
  photoBtn: {
    borderWidth: 1,
    borderColor: 'rgba(151,206,76,0.4)',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 6,
    overflow: 'hidden',
  },
  photoBtnText: { color: GOLD, fontSize: 14, fontWeight: '600' },
  photoPreview: { width: '100%', height: 140, borderRadius: 10 },
  saveBtn: { backgroundColor: GOLD, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 18 },
  saveBtnText: { color: '#0a1503', fontSize: 16, fontWeight: '700' },
  cancelBtn: { paddingVertical: 12, alignItems: 'center' },
  cancelBtnText: { color: DIM, fontSize: 14 },
  deleteRestaurantBtn: { alignItems: 'center', paddingVertical: 14, marginTop: 8 },
  deleteRestaurantText: { color: ROSE, fontSize: 14, fontWeight: '700' },
});
