"use client";

import * as React from "react";

import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";

import { BAR, PLAIN_PAGES } from "@/lib/brand";

/** How many violet heads are open: Add record, on a phone. */
let heads = 0;
const listeners = new Set<() => void>();

function changeHeads(by: number) {
  heads += by;
  listeners.forEach((tell) => tell());
}

/** While `open`, the bar carries on the violet head under it. */
export function useVioletBar(open: boolean) {
  React.useEffect(() => {
    if (!open) return;
    // From `lg` the head is in a dialog, nowhere near the bar.
    if (window.matchMedia("(min-width: 64rem)").matches) return;
    changeHeads(1);
    return () => changeHeads(-1);
  }, [open]);
}

/**
 * Keeps the phone's status bar the colour of the screen under it.
 *
 * Next's own `themeColor` can only follow the phone's theme, so a light
 * Paisa on a dark phone sat under a black bar, and changing screen took the
 * tag away for a moment, which flashed white. This one tag is made by the
 * script in the root layout before anything paints, and kept here, first in
 * the head.
 */
export function StatusBar() {
  const pathname = usePathname();
  const { resolvedTheme } = useTheme();
  const violet = React.useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => heads > 0,
    () => false,
  );

  // Before paint, so the bar and the screen change together.
  React.useLayoutEffect(() => {
    if (!resolvedTheme) return;
    const under = violet
      ? BAR.hero
      : PLAIN_PAGES.test(pathname)
        ? BAR.page
        : BAR.ground;
    const color = under[resolvedTheme === "dark" ? "dark" : "light"];

    const keep = () => {
      let tag = document.head.querySelector<HTMLMetaElement>(
        "meta[data-status-bar]",
      );
      if (!tag) {
        tag = document.createElement("meta");
        tag.name = "theme-color";
        tag.dataset.statusBar = "";
      }
      if (tag.content !== color) tag.content = color;
      // The browser takes the first tag that fits.
      const first = document.head.querySelector('meta[name="theme-color"]');
      if (first !== tag) document.head.prepend(tag);
    };
    keep();
    // React clears out what it did not put in the head when it starts, and
    // Next writes its own tags again on every change of screen.
    const watch = new MutationObserver(keep);
    watch.observe(document.head, { childList: true });
    return () => watch.disconnect();
  }, [pathname, resolvedTheme, violet]);

  return null;
}
