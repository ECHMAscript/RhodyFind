import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { MaterialCommunityIcons } from '@/components/Icon';
import { loadSpatialEngine } from '@/lib/spatial/engine';

// Start loading the C++ k-d tree (WebAssembly) right away; searches use it once it's ready.
loadSpatialEngine();

// The browser tab's title for each page. (The screens' `title` options below
// don't reach document.title with the header hidden, so every tab read just
// "RhodyFind".)
const TITLES: [RegExp, string][] = [
  [/^\/map/, 'Map'],
  [/^\/clubs/, 'Clubs & Events'],
  [/^\/health/, 'Health Services'],
  [/^\/shuttle/, 'URI Shuttle'],
  [/^\/performance/, 'Performance'],
  [/^\/place\//, 'Place'],
  [/^\/menu\//, 'Menu'],
];

export default function RootLayout() {
  const pathname = usePathname();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const page = TITLES.find(([re]) => re.test(pathname))?.[1];
    document.title = page ? `${page} · RhodyFind` : 'RhodyFind · Find your way around URI';
  }, [pathname]);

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
