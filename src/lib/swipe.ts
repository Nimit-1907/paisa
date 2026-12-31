/** How wide each button a swipe uncovers is, and so how far a row parks. */
export const SWIPE_ACTION_WIDTH = 88;

/** How much further than its buttons a row can be pulled. */
export const SWIPE_STRETCH = 24;

/**
 * Where one button sits while the row is pulled `pulled` pixels off it.
 *
 * The buttons share what is uncovered: each starts `at` from the edge and is
 * `middle` wide to its centre, so they spread as the row goes and stretch
 * when it is pulled too far. `size` is the icon's, full once it is all in view.
 */
export function swipeSlot(pulled: number, count: number, index: number) {
  const slot = Math.max(0, pulled) / count;
  return {
    at: slot * index,
    middle: slot / 2,
    size: Math.min(1, 0.6 + (0.4 * slot) / SWIPE_ACTION_WIDTH),
  };
}

/**
 * Where a row is while a finger drags it `dx` from where it was.
 *
 * It only travels towards a side that has buttons. One that starts open only
 * goes back to closed: the other side takes a swipe of its own, or closing
 * Delete a little too briskly would open Edit.
 */
export function dragSwipe(
  base: number,
  dx: number,
  counts: { left: number; right: number },
): number {
  const reach = (count: number) =>
    count > 0 ? count * SWIPE_ACTION_WIDTH + SWIPE_STRETCH : 0;
  const min = base > 0 ? 0 : -reach(counts.right);
  const max = base < 0 ? 0 : reach(counts.left);
  return Math.max(min, Math.min(max, base + dx)) || 0;
}

/**
 * Where a row comes to rest when the finger lifts.
 *
 * `left` and `right` count the buttons parked against each edge: a swipe
 * right (a positive offset) uncovers the left edge's. Past half the
 * buttons' width the row parks fully open, short of it the row closes,
 * and a side with no buttons never opens.
 */
export function settleSwipe(
  offset: number,
  counts: { left: number; right: number },
): number {
  const leftWidth = counts.left * SWIPE_ACTION_WIDTH;
  const rightWidth = counts.right * SWIPE_ACTION_WIDTH;

  if (leftWidth > 0 && offset >= leftWidth / 2) return leftWidth;
  if (rightWidth > 0 && offset <= -rightWidth / 2) return -rightWidth;
  return 0;
}
