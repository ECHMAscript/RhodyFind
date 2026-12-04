import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

// Native: the map opens in a full-screen sheet. The web build animates the
// box's edges outward instead (ExpandableFrame.web.tsx).
export function ExpandableFrame({
  expanded,
  onCollapse,
  children,
}: {
  expanded: boolean;
  onCollapse: () => void;
  onShift: (dx: number, dy: number) => void;
  onHandle?: (move: (open: boolean) => void) => void;
  onGlide?: (dx: number, dy: number, ms: number) => void;
  children: ReactNode;
}) {
  if (!expanded) return <View style={StyleSheet.absoluteFill}>{children}</View>;
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onCollapse}>
      <Pressable style={styles.scrim} onPress={onCollapse} />
      <View style={styles.sheet}>{children}</View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(4,30,66,0.55)' },
  sheet: { position: 'absolute', top: 48, left: 10, right: 10, bottom: 24, borderRadius: 18, overflow: 'hidden' },
});
