// A row of cards that moves sideways: swipe it on a phone, drag it with the
// mouse or use the arrows on a computer. It settles on a card each time
// (scroll snapping), and a drag never counts as a tap on the card under it.
import { Children, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@/components/Icon';
import { colors, shadow } from '@/theme';

const web = Platform.OS === 'web';

export function Carousel({
  children,
  itemWidth,
  gap = 12,
  arrows = true,
  label,
}: {
  children: ReactNode;
  /** Each card's width, for snapping. */
  itemWidth: number;
  gap?: number;
  /** Arrow buttons at the sides (computers). */
  arrows?: boolean;
  label?: string;
}) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const step = itemWidth + gap;

  const items = Children.toArray(children);
  const count = items.length;
  const node = () => scroller.current?.getScrollableNode?.() as HTMLElement | undefined;

  const updateEdges = () => {
    const el = node();
    if (!el) return;
    setEdges({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4 });
  };

  // Glide to a card in code (arrows, the end of a drag). Browsers don't run a
  // smooth scroll on a row with mandatory snapping, and turning snapping back
  // on mid-glide pulls the row back to the card it was last snapped to; so
  // snapping is off for the glide and back on once it has landed on a card.
  const glide = (el: HTMLElement, to: number) => {
    const max = el.scrollWidth - el.clientWidth;
    const left = Math.max(0, Math.min(max, to));
    el.style.scrollSnapType = 'none';
    el.scrollTo({ left, behavior: 'smooth' });
    let done = false;
    const land = () => {
      if (done) return;
      done = true;
      el.removeEventListener('scrollend', land);
      el.scrollLeft = left;
      el.style.scrollSnapType = 'x mandatory';
    };
    el.addEventListener('scrollend', land);
    // Browsers without scrollend (and a glide of 0 px, which fires none).
    setTimeout(land, 700);
  };

  // Mouse dragging (touch already scrolls natively, with the browser's own
  // snapping). While dragging the row follows the pointer; on release it
  // glides to the nearest card.
  useEffect(() => {
    const el = node();
    if (!web || !el) return;
    // Each card is a snap point (React Native Web drops this style if passed as a prop).
    // The last card snaps to the end of the row, so the very end is a resting
    // place too (otherwise the browser pulls the row back to a card's start).
    const cards = Array.from(el.firstElementChild?.children ?? []) as HTMLElement[];
    cards.forEach((card, i) => (card.style.scrollSnapAlign = i === cards.length - 1 ? 'end' : 'start'));
    el.style.scrollSnapType = 'x mandatory';
    el.style.cursor = 'grab';
    let startX = 0;
    let startScroll = 0;
    let moved = 0;
    let lastDx = 0;
    let dragging = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      dragging = true;
      moved = 0;
      startX = e.clientX;
      lastDx = 0;
      startScroll = el.scrollLeft;
      el.style.scrollSnapType = 'none';
      el.style.cursor = 'grabbing';
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      lastDx = dx;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 4) {
        el.scrollLeft = startScroll - dx;
        e.preventDefault();
      }
    };
    const up = () => {
      if (!dragging) return;
      dragging = false;
      el.style.cursor = 'grab';
      if (moved <= 4) {
        el.style.scrollSnapType = 'x mandatory';
        return;
      }
      // Settle on the next card in the direction of the drag, so the row
      // never springs back against it: dragging toward the end lands on the
      // following card (or the end itself), dragging back on the one before.
      const at = el.scrollLeft / step;
      // (A hair of slack, so sitting exactly on a card doesn't skip past it.)
      const card = (lastDx < 0 ? Math.ceil(at - 0.01) : Math.floor(at + 0.01)) * step;
      glide(el, card);
    };
    // A drag ends with a click on the card under the pointer: swallow it.
    const click = (e: MouseEvent) => {
      if (moved > 4) {
        e.preventDefault();
        e.stopPropagation();
        moved = 0;
      }
    };
    // Images and links can start the browser's own drag; stop that.
    const dragStart = (e: DragEvent) => e.preventDefault();
    // Pressing a card would focus it, and the browser then scrolls the focused
    // card back into view, undoing the drag. Clicks still work without it, and
    // keyboard focus (Tab) is unaffected. This also stops text being selected.
    const mouseDown = (e: MouseEvent) => {
      if (e.button === 0) e.preventDefault();
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    el.addEventListener('click', click, true);
    el.addEventListener('dragstart', dragStart);
    el.addEventListener('mousedown', mouseDown);
    // Show or hide the arrows as the row moves (re-rendering only when one changes).
    const onScroll = () => {
      const start = el.scrollLeft < 4;
      const end = el.scrollLeft + el.clientWidth > el.scrollWidth - 4;
      setEdges((e) => (e.start === start && e.end === end ? e : { start, end }));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('click', click, true);
      el.removeEventListener('dragstart', dragStart);
      el.removeEventListener('mousedown', mouseDown);
    };
  }, [step, count]);

  const page = (dir: 1 | -1) => {
    const el = node();
    if (!el) return;
    // A screenful at a time, landing on a card.
    const by = Math.max(step, Math.floor(el.clientWidth / step) * step);
    const here = Math.round(el.scrollLeft / step) * step;
    glide(el, here + dir * by);
  };

  return (
    <View style={styles.wrap} accessibilityLabel={label}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.row, { gap }]}
        onLayout={updateEdges}
        // Phones (native): stop on a card.
        snapToInterval={web ? undefined : step}
        decelerationRate="fast"
      >
        {items.map((child, i) => (
          <View key={i} style={{ width: itemWidth }}>
            {child}
          </View>
        ))}
      </ScrollView>
      {web && arrows && !edges.start && <Arrow side="left" onPress={() => page(-1)} />}
      {web && arrows && !edges.end && <Arrow side="right" onPress={() => page(1)} />}
    </View>
  );
}

function Arrow({ side, onPress }: { side: 'left' | 'right'; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }: any) => [styles.arrow, side === 'left' ? styles.left : styles.right, hovered && styles.arrowHover]}
      accessibilityRole="button"
      accessibilityLabel={side === 'left' ? 'Scroll back' : 'Scroll forward'}
    >
      <MaterialCommunityIcons name={side === 'left' ? 'chevron-left' : 'chevron-right'} size={26} color={colors.navy} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  row: { paddingBottom: 8, paddingRight: 4 },
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -26,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  arrowHover: { backgroundColor: colors.keaneyTint },
  left: { left: -14 },
  right: { right: -14 },
});
