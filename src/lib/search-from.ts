/** Where the search button was when it was tapped, for the field to grow from. */
let tapped: { box: DOMRect; at: number } | null = null;

/** Longer than this and the field opened for some other reason. */
const FRESH_MS = 4000;

export function searchTapped(button: HTMLElement) {
  tapped = { box: button.getBoundingClientRect(), at: performance.now() };
}

/** Once, and only just after the tap. */
export function takeSearchTap(): DOMRect | null {
  const last = tapped;
  tapped = null;
  return last && performance.now() - last.at < FRESH_MS ? last.box : null;
}
