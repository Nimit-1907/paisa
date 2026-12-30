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

  const { x, y } = centre(from);
  const reach = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  const root = document.documentElement;
  // Only this change is drawn this way: see globals.css.
  root.dataset.wipe = "";
  const wipe = document.startViewTransition(() => flushSync(change));
  wipe.ready
    .then(() =>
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
      ),
    )
    // Tapped again before it began: the theme is right, without the wipe.
    .catch(() => undefined);
  wipe.finished
    .catch(() => undefined)
    .finally(() => {
      delete root.dataset.wipe;
    });
}

/** The top right corner when nothing was tapped, as from the palette. */
function centre(from?: Element | null): Point {
  const box = from?.getBoundingClientRect();
  return box && box.width > 0
    ? { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    : { x: window.innerWidth, y: 0 };
}
