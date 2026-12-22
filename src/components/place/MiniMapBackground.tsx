import { StyleSheet, View } from 'react-native';
import MapView from 'react-native-maps';

/**
 * The map behind a place page's pin, centered on the point. Native (iOS/Android):
 * the phone's own map, held still. The web build uses MiniMapBackground.web.tsx.
 */
export function MiniMapBackground({ lat, lng }: { lat: number; lng: number }) {
  return (
    // Touches pass through to the card, which opens the full map.
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <MapView
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: lat, longitude: lng, latitudeDelta: 0.0016, longitudeDelta: 0.0016 }}
        // Android draws it as a plain picture, which is much lighter in a scrolling page.
        liteMode
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsPointsOfInterests={false}
      />
    </View>
  );
}
