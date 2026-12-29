"use client";

import * as React from "react";

/** After an answer: once it is read, and twice more for a slow phone. */
const AFTER = [80, 500, 2_000];

/**
 * Makes sure a refreshed screen is drawn as soon as it has arrived.
 *
 * React can miss the signal that the new page is ready when the answer lands
 * while it is drawing something else, such as the toast for the same save.
 * The update is then left waiting until anything on the screen changes: a
 * bill just paid stayed in the list until its toast, and the Undo on it, had
 * gone (about one save in eight, Next 15.5.29). Any change makes React look
 * at what is waiting again, so this makes one that draws nothing.
 */
export function RefreshWake() {
  const [, wake] = React.useReducer((count: number) => count + 1, 0);

  React.useEffect(() => {
    if (typeof PerformanceObserver === "undefined") return;
    let timers: number[] = [];

    const observer = new PerformanceObserver((list) => {
      const answered = list
        .getEntries()
        .some(
          (entry) =>
            (entry as PerformanceResourceTiming).initiatorType === "fetch" &&
            entry.name.startsWith(window.location.origin),
        );
      if (!answered) return;
      for (const timer of timers) window.clearTimeout(timer);
      timers = AFTER.map((delay) => window.setTimeout(wake, delay));
    });
    observer.observe({ type: "resource" });

    return () => {
      observer.disconnect();
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  return null;
}
