import { lazy, Suspense, useEffect } from 'react';
import { Platform } from 'react-native';
import { Slot, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { MaterialCommunityIcons } from '@/components/Icon';
import { loadSpatialEngine } from '@/lib/spatial/engine';
import { FEATURES } from '@/features/flags';

// Start loading the C++ k-d tree (WebAssembly) right away; searches use it once it's ready.
loadSpatialEngine();

// Emily, the experimental chat helper, loads on its own after the page, so it
// never slows the first paint. Off in src/features/flags.ts: never loaded.
const Emily = FEATURES.emily ? lazy(() => import('@/features/emily/Emily')) : null;
const emily = Emily && (
  <Suspense fallback={null}>
    <Emily />
  </Suspense>
);

// The browser tab's title for each page. (The screens' `title` options below
// don't reach document.title with the header hidden, so every tab read just
// "RhodyFind".)
const TITLES: [RegExp, string][] = [
  [/^\/map/, 'Map'],
  [/^\/clubs/, 'Clubs & Events'],
  [/^\/health/, 'Health Services'],
  [/^\/shuttle/, 'URI Shuttle'],
  [/^\/performance/, 'Performance'],
  [/^\/menu\//, 'Menu'],
];

export default function RootLayout() {
  const pathname = usePathname();
  useEffect(() => {
    // A place's page titles the tab with the place's name itself.
    if (Platform.OS !== 'web' || pathname.startsWith('/place/')) return;
    const page = TITLES.find(([re]) => re.test(pathname))?.[1];
    document.title = page ? `${page} · RhodyFind` : 'RhodyFind · Find your way around URI';
  }, [pathname]);

  // The icon font. On the web the page draws straight away (the font is
  // preloaded by the HTML, and icons appear the moment it lands, a few ms);
  // waiting for it kept the whole page blank. The native app waits, as
  // before.
  const [loaded] = useFonts(MaterialCommunityIcons.font);
  if (!loaded && Platform.OS !== 'web') return null;

  // On the web, only the page in the address bar is mounted. A stack (the
  // native pattern) kept every visited page alive under the current one: after
  // Home -> Shuttle -> Home -> Shuttle there were two of each, both shuttle
  // pages polling TransLoc and running GPS. The browser's own history handles
  // Back. The native app keeps the stack, for its swipe-back gesture.
  if (Platform.OS === 'web')
    return (
      <>
        <Slot />
        {emily}
      </>
    );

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
      {emily}
    </>
  );
}
