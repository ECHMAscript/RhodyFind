import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme';

const Z = 17;

/**
 * The map behind a place page's pin: OpenStreetMap tiles around the point
 * (3 x 3 at zoom 17), shifted so the point sits in the middle.
 */
export function MiniMapBackground({ lat, lng }: { lat: number; lng: number }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const n = 2 ** Z;
  const xt = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const yt = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const ix = Math.floor(xt);
  const iy = Math.floor(yt);
  const offX = size.w / 2 - (xt - ix) * 256;
  const offY = size.h / 2 - (yt - iy) * 256;
  const tiles = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      tiles.push(
        <Image
          key={`${dx},${dy}`}
          source={{ uri: `https://tile.openstreetmap.org/${Z}/${ix + dx}/${iy + dy}.png` }}
          style={{ position: 'absolute', width: 256, height: 256, left: offX + dx * 256, top: offY + dy * 256 }}
        />,
      );
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {size.w > 0 && tiles}
      <Text style={styles.credit}>© OpenStreetMap contributors</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  credit: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 10,
    color: colors.text,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },
});
