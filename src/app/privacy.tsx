import { Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Header } from '@/components/Header';
import policy from '@/data/privacy.json';
import { breakpoints, colors, radius, shadow } from '@/theme';

const OSM = 'https://www.openstreetmap.org/copyright';

/** The privacy policy (linked from the app stores) and who makes RhodyFind. The words are in data/privacy.json. */
export default function PrivacyScreen() {
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  return (
    <View style={styles.screen}>
      <Header crumbs={[{ label: 'Privacy & About' }]} />
      <ScrollView contentContainerStyle={[styles.content, compact && styles.contentCompact]}>
        <Text style={[styles.title, compact && styles.titleCompact]} accessibilityRole="header">
          Privacy policy
        </Text>
        <Text style={styles.updated}>Last updated {policy.updated}</Text>
        <View style={[styles.card, compact && styles.cardCompact]}>
          {policy.sections.map((s) => (
            <View key={s.title} style={styles.section}>
              <Text style={styles.heading} accessibilityRole="header">
                {s.title}
              </Text>
              {s.body.map((p) => (
                <Text key={p} style={styles.body}>
                  {p}
                </Text>
              ))}
            </View>
          ))}
          <Text style={styles.link} onPress={() => Linking.openURL(policy.contact)} accessibilityRole="link">
            Contact us on GitHub
          </Text>
        </View>

        <View style={[styles.card, compact && styles.cardCompact]}>
          <Text style={styles.heading} accessibilityRole="header">
            About RhodyFind
          </Text>
          <Text style={styles.body}>
            RhodyFind is an independent student project. It is not made, endorsed or run by the University of Rhode Island. Hours, menus,
            prices and events can change; check with the place itself when it matters.
          </Text>
          <Text style={styles.body}>
            Walking paths and website maps use data © OpenStreetMap contributors, available under the Open Database License. Photo credits
            appear with each photo.
          </Text>
          <Text style={styles.link} onPress={() => Linking.openURL(OSM)} accessibilityRole="link">
            OpenStreetMap copyright and license
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 32, paddingBottom: 96, gap: 16, maxWidth: 820, width: '100%', alignSelf: 'center' },
  contentCompact: { padding: 16, paddingBottom: 96 },
  title: { fontSize: 32, fontWeight: '800', color: colors.navy },
  titleCompact: { fontSize: 26 },
  updated: { fontSize: 14, color: colors.textMuted, marginTop: -10 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 28, gap: 22, ...shadow.card },
  cardCompact: { padding: 18 },
  section: { gap: 8 },
  heading: { fontSize: 18, fontWeight: '800', color: colors.navy },
  body: { fontSize: 15, lineHeight: 23, color: colors.text },
  link: { fontSize: 15, fontWeight: '700', color: colors.navy, textDecorationLine: 'underline' },
});
