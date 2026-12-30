import { flushSync } from "react-dom";

import { wantsLessMotion } from "@/lib/motion";

/** Where the last press was, for the new theme to start from. */
type Point = { x: number; y: number };

const dark = () => document.documentElement.classList.contains("dark");

/**
 * The new theme spreads out from what was tapped, like ink.
 *
 * `change` must set the theme. It is called at once where the browser cannot
 * do this, where less motion is wanted, and where nothing would change, such
 * as System on a phone that is dark already.
 */
export function wipeTheme(
  value: "light" | "dark" | "system",
  change: () => void,
  from?: Element | null,
): void {
  const next =
    value === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : value === "dark";
  if (
    next === dark() ||
    typeof document.startViewTransition !== "function" ||
    wantsLessMotion()
  ) {
    change();
    return;
  }

  const at = centre(from);
  const root = document.documentElement;
  // Only this change is drawn this way: see globals.css.
  root.dataset.wipe = "";
  const corner = markCorner();
  const wipe = document.startViewTransition(() => flushSync(change));
  wipe.ready
    .then(() => {
      const shift = shiftOf(root);
      const x = at.x + shift.x;
      const y = at.y + shift.y;
      const reach = Math.hypot(
        Math.max(x, window.innerWidth - x),
        // Of the picture, which can be taller than the page.
        Math.max(y, window.screen.height - y),
      );
      root.animate(
        {
          clipPath: [
            `circle(0 at ${x}px ${y}px)`,
            `circle(${reach}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 480,
          easing: "cubic-bezier(0.4, 0, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    // Tapped again before it began: the theme is right, without the wipe.
    .catch(() => undefined);
  wipe.finished
    .catch(() => undefined)
    .finally(() => {
      delete root.dataset.wipe;
      corner.remove();
    });
}

/** The top right corner when nothing was tapped, as from the palette. */
function centre(from?: Element | null): Point {
  const box = from?.getBoundingClientRect();
  return box && box.width > 0
    ? { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    : { x: window.innerWidth, y: 0 };
}

const CORNER = "wipe-corner";

/**
 * An unseen mark in the page's own top left corner.
 *
 * The browser's picture of the page can start higher than the page does:
 * Chrome on a phone has the space under its address bar in it. Where this
 * mark lands in the picture is how far apart the two are.
 */
function markCorner(): HTMLElement {
  const mark = document.createElement("div");
  mark.setAttribute("aria-hidden", "true");
  mark.style.cssText =
    "position:fixed;top:0;left:0;width:1px;height:1px;pointer-events:none";
  mark.style.setProperty("view-transition-name", CORNER);
  document.body.append(mark);
  return mark;
}

function shiftOf(root: Element): Point {
  const { transform } = getComputedStyle(
    root,
    `::view-transition-group(${CORNER})`,
  );
  if (!transform || transform === "none") return { x: 0, y: 0 };
  const { m41, m42 } = new DOMMatrixReadOnly(transform);
  return { x: m41, y: m42 };
}
