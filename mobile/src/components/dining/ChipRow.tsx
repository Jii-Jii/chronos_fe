import { useEffect, useRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, type ScrollViewInstance } from 'react-native';

/** How far the row reaches past the screen's side padding, so chips scroll right up to the edges. */
const EDGE = 24;

/**
 * One row of chips that scrolls sideways. A finger (or trackpad) already does that; in a browser a mouse
 * cannot, so here the wheel and dragging scroll it too.
 */
export function ChipRow({ children }: { children: ReactNode }) {
  const row = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = (row.current as unknown as { getScrollableNode: () => HTMLElement }).getScrollableNode();
    let from: { x: number; left: number } | null = null;
    let dragged = false;
    const wheel = (event: WheelEvent) => {
      // A sideways wheel or trackpad swipe works by itself; turn an up/down wheel into one.
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      node.scrollLeft += event.deltaY;
      event.preventDefault();
    };
    const down = (event: MouseEvent) => {
      from = { x: event.clientX, left: node.scrollLeft };
      dragged = false;
    };
    const move = (event: MouseEvent) => {
      if (!from) return;
      if (Math.abs(event.clientX - from.x) > 5) dragged = true;
      if (dragged) node.scrollLeft = from.left + from.x - event.clientX;
    };
    const up = () => { from = null; };
    // Letting go after a drag must not also choose the chip under the mouse.
    const click = (event: MouseEvent) => {
      if (dragged) event.stopPropagation();
      dragged = false;
    };
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('mousedown', down);
    node.addEventListener('click', click, true);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    return () => {
      node.removeEventListener('wheel', wheel);
      node.removeEventListener('mousedown', down);
      node.removeEventListener('click', click, true);
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
  }, []);

  return (
    <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} style={styles.row} contentContainerStyle={styles.content}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // A horizontal list would otherwise stretch to fill the screen. A swipe on the web must not select the labels.
  row: { flexGrow: 0, flexShrink: 0, marginHorizontal: -EDGE, userSelect: 'none' },
  content: { alignItems: 'center', gap: 8, paddingHorizontal: EDGE },
});
