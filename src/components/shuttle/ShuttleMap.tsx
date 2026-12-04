import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { decodePolyline } from '@/data/shuttle';
import { colors } from '@/theme';
import type { ShuttleMapProps } from './types';

// Native (iOS/Android) shuttle map: routes and buses, without the web map's
// gliding animation. The web build uses ShuttleMap.web.tsx.
export const ShuttleMap = memo(function ShuttleMap({ live, showRoutes, enabled, height, userFix, target, walkPath }: ShuttleMapProps) {
  const lines = useMemo(
    () => live.routes.map((r) => ({ r, pts: decodePolyline(r.line).map((p) => ({ latitude: p.lat, longitude: p.lng })) })),
    [live.routes],
  );
  return (
    <View style={{ height }}>
      <MapView
        style={StyleSheet.absoluteFill}
        showsUserLocation={!!userFix}
        showsCompass
        initialRegion={{ latitude: 41.4875, longitude: -71.531, latitudeDelta: 0.014, longitudeDelta: 0.014 }}
      >
        {showRoutes &&
          lines
            .filter(({ r }) => enabled.has(r.id))
            .map(({ r, pts }) => <Polyline key={r.id} coordinates={pts} strokeColor={r.color} strokeWidth={5} />)}
        {[...live.tracks.values()].map((t) => (
          <Marker key={t.id} coordinate={{ latitude: t.next.lat, longitude: t.next.lng }} title={`Bus ${t.name}`} pinColor={colors.navy} />
        ))}
        {walkPath && walkPath.length > 1 && (
          <Polyline
            coordinates={walkPath.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor="#1F5FD1"
            strokeWidth={4}
            lineDashPattern={[2, 8]}
          />
        )}
        {target && <Marker coordinate={{ latitude: target.lat, longitude: target.lng }} title={target.name} pinColor="#F2B705" />}
      </MapView>
    </View>
  );
});
