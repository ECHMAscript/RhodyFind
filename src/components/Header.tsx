import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Link, router, usePathname, type Href } from 'expo-router';
import { MaterialCommunityIcons } from '@/components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, breakpoints } from '@/theme';

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <Text style={[styles.logo, { fontSize: size }]} accessibilityRole="header">
      <Text style={{ color: colors.navy }}>Rhody</Text>
      <Text style={{ color: colors.keaney }}>Find</Text>
    </Text>
  );
}

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/map', label: 'Map' },
  { href: '/clubs', label: 'Clubs' },
  { href: '/performance', label: 'Performance' },
] as const;

/** One step of the breadcrumb trail: a link, or (the last one) where you are. */
export type Crumb = { label: string; href?: Href };

/**
 * Where you are: Home › Map › Classes › Swan Hall. On a computer it sits in
 * the header bar beside the logo (no extra height); on a phone it's a slim row
 * under the bar that scrolls sideways if it's long.
 */
function Breadcrumbs({ crumbs, inline }: { crumbs: Crumb[]; inline: boolean }) {
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const trail = (
    <>
      <Pressable
        onPress={back}
        style={({ hovered }: any) => [styles.crumbBack, hovered && styles.crumbHover]}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <MaterialCommunityIcons name="arrow-left" size={16} color={colors.navy} />
      </Pressable>
      <Link href="/" asChild>
        <Pressable
          style={({ hovered }: any) => [styles.crumbHome, hovered && styles.crumbHover]}
          accessibilityRole="link"
          accessibilityLabel="Home"
        >
          <MaterialCommunityIcons name="home" size={15} color={colors.textMuted} />
        </Pressable>
      </Link>
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <View key={`${i}-${c.label}`} style={[styles.crumbItem, last && styles.crumbItemLast]}>
            <MaterialCommunityIcons name="chevron-right" size={14} color={colors.gray} />
            {c.href && !last ? (
              <Link href={c.href} asChild>
                <Pressable style={({ hovered }: any) => [styles.crumbLink, hovered && styles.crumbHover]} accessibilityRole="link">
                  <Text style={styles.crumbText} numberOfLines={1}>
                    {c.label}
                  </Text>
                </Pressable>
              </Link>
            ) : (
              <Text style={[styles.crumbText, styles.crumbCurrent]} numberOfLines={1} accessibilityRole="text" aria-current="page">
                {c.label}
              </Text>
            )}
          </View>
        );
      })}
    </>
  );
  if (inline)
    return (
      <View style={styles.crumbsInline} accessibilityRole={'navigation' as never} accessibilityLabel="Breadcrumb">
        <View style={styles.crumbDivider} />
        {trail}
      </View>
    );
  return (
    <View style={styles.crumbsRow} accessibilityRole={'navigation' as never} accessibilityLabel="Breadcrumb">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.crumbsScroll}>
        {trail}
      </ScrollView>
    </View>
  );
}

// Memoized: the map screen re-renders on every GPS fix, the header never needs to.
export const Header = memo(function Header({ crumbs }: { crumbs?: Crumb[] }) {
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  // Room for the trail beside the logo only on wide screens.
  const inline = width >= breakpoints.laptop;

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={[styles.bar, compact && styles.barCompact]}>
        <View style={styles.left}>
          <Link href="/" asChild>
            <Pressable accessibilityLabel="RhodyFind home">
              <Logo size={compact ? 20 : 26} />
            </Pressable>
          </Link>
          {crumbs && inline && <Breadcrumbs crumbs={crumbs} inline />}
        </View>
        <View style={[styles.nav, compact && styles.navCompact]}>
          {NAV.map((item) => {
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} asChild>
                <Pressable style={styles.navItem}>
                  <Text style={[styles.navText, compact && styles.navTextCompact, active && styles.navTextActive]}>{item.label}</Text>
                  <View style={[styles.underline, active && styles.underlineActive]} />
                </Pressable>
              </Link>
            );
          })}
        </View>
      </View>
      {crumbs && !inline && <Breadcrumbs crumbs={crumbs} inline={false} />}
    </SafeAreaView>
  );
});

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.border, zIndex: 10 },
  bar: {
    height: 68,
    paddingHorizontal: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    maxWidth: 1440,
    width: '100%',
    alignSelf: 'center',
  },
  barCompact: { height: 56, paddingHorizontal: 16 },
  logo: { fontWeight: '900', fontStyle: 'italic', letterSpacing: -0.5 },
  left: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0, marginRight: 16 },
  crumbsInline: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0, marginLeft: 16, gap: 2 },
  crumbDivider: { width: 1, height: 22, backgroundColor: colors.border, marginRight: 12 },
  crumbsRow: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: '#FAFCFE' },
  crumbsScroll: { flexDirection: 'row', alignItems: 'center', height: 32, paddingHorizontal: 12, gap: 2 },
  crumbBack: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginRight: 2 },
  crumbHome: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  crumbHover: { backgroundColor: colors.keaneyTint },
  crumbItem: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  crumbItemLast: { flexShrink: 1, minWidth: 0 },
  crumbLink: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  crumbText: { fontSize: 13, fontWeight: '600', color: colors.textMuted, maxWidth: 220 },
  crumbCurrent: { color: colors.navy, fontWeight: '800', paddingHorizontal: 6 },
  nav: { flexDirection: 'row', gap: 24 },
  navCompact: { gap: 12 },
  navItem: { paddingVertical: 6, alignItems: 'center' },
  navText: { fontSize: 15, fontWeight: '500', color: colors.textMuted },
  navTextCompact: { fontSize: 14 },
  navTextActive: { color: colors.navy, fontWeight: '700' },
  underline: { marginTop: 4, height: 3, width: '100%', borderRadius: 2, backgroundColor: 'transparent' },
  underlineActive: { backgroundColor: colors.navy },
});
