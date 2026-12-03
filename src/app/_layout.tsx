import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { loadSpatialEngine } from '@/lib/spatial/engine';

// Start loading the C++ k-d tree (WebAssembly) right away; searches use it once it's ready.
loadSpatialEngine();

export default function RootLayout() {
  // The web map draws its pins with this icon font, so load it before rendering.
  const [loaded] = useFonts(MaterialCommunityIcons.font);
  if (!loaded) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" options={{ title: 'RhodyFind' }} />
        <Stack.Screen name="map" options={{ title: 'Map · RhodyFind' }} />
        <Stack.Screen name="performance" options={{ title: 'Performance · RhodyFind' }} />
        <Stack.Screen name="place/[id]" options={{ title: 'Place · RhodyFind' }} />
        <Stack.Screen name="menu/[id]" options={{ title: 'Menu · RhodyFind' }} />
        <Stack.Screen name="clubs" options={{ title: 'Clubs & Events · RhodyFind' }} />
        <Stack.Screen name="health" options={{ title: 'Health Services · RhodyFind' }} />
        <Stack.Screen name="shuttle" options={{ title: 'URI Shuttle · RhodyFind' }} />
      </Stack>
    </>
  );
}
