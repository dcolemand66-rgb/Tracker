import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { GOLD, INK, DIM } from './theme';
import { dishesOf, dishPrice } from './placeKit';

// The starred dishes for a restaurant, so what caught your eye is right on
// its card.
export function favoriteItems(restaurant) {
  return dishesOf(restaurant).filter((d) => d.favorite);
}

export default function FavoriteItems({ restaurant, max = 3 }) {
  const favs = favoriteItems(restaurant);
  if (favs.length === 0) return null;
  const shown = favs.slice(0, max);
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>★ Favorites</Text>
      {shown.map((it) => (
        <View key={it.id} style={styles.row}>
          {it.image ? <Image source={{ uri: it.image }} style={styles.thumb} /> : null}
          <Text style={styles.name} numberOfLines={1}>
            {it.name}
          </Text>
          {dishPrice(it.price) ? <Text style={styles.price}>{dishPrice(it.price)}</Text> : null}
        </View>
      ))}
      {favs.length > max ? <Text style={styles.more}>+{favs.length - max} more</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(151,206,76,0.3)',
  },
  title: { color: GOLD, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  thumb: { width: 30, height: 30, borderRadius: 8, marginRight: 10 },
  name: { flex: 1, color: INK, fontSize: 14, fontWeight: '600' },
  price: { color: DIM, fontSize: 13, fontWeight: '700', marginLeft: 8 },
  more: { color: DIM, fontSize: 12, marginTop: 4 },
});
