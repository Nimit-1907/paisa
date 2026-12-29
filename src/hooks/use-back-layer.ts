"use client";

import * as React from "react";

import { flushSync } from "react-dom";

/**
 * The phone's Back button closes what is on top, not the app.
 *
 * Each open layer (Add Record, then a panel over it) has one history step,
 * made when it opens. That it is made then matters: Chrome on Android skips
 * steps the page added without a tap, so a step put back after each Back
 * works on a desktop and leaves the app on a phone.
 *
 * On only inside `BackLayers`, which FullScreenSheet provides: the app's
 * other sheets can close by following a link, and going back a step there
 * would undo the link.
 */
export const BackLayers = React.createContext(false);

type Layer = { close: () => void; href: string };

const layers: Layer[] = [];
/** History steps this module has added and not yet taken back. */
let steps = 0;
/** Our own history.go is on its way; the popstate it causes is not a press. */
let going = false;
let listening = false;
/** What was asked to run once that step back has landed. */
const waiting: (() => void)[] = [];

function onPopState(event: PopStateEvent) {
  if (!going && steps === 0) return;

  const top = layers.at(-1);
  if (!going && top && window.location.href !== top.href) {
    // Chrome skipped our step and went to the page before this one. That is
    // the router's to show; every layer here belonged to the page left.
    steps = 0;
    for (const layer of layers.splice(0)) layer.close();
    return;
  }

  // Same page, same URL: the router has nothing to restore, and letting it
  // try would drop a refresh that is still on its way (the one after a save).
  event.stopImmediatePropagation();

  if (going) {
    going = false;
    steps = Math.min(steps, layers.length);
    settle();
    if (!going) for (const run of waiting.splice(0)) run();
    return;
  }

  steps -= 1;
  layers.pop()?.close();
}

/** One step per open layer: adds what is missing, takes back what is over. */
function settle() {
  if (going) return;
  while (steps < layers.length) {
    window.history.pushState(null, "");
    steps += 1;
  }
  if (steps > layers.length) {
    going = true;
    window.history.go(layers.length - steps);
  }
}

/**
 * Closes a layer, then changes the address.
 *
 * Closing one takes its history step back, which the browser does a moment
 * later. A new address given in between would be what gets stepped back
 * over, leaving the old one in the bar.
 */
export function closeThen(close: () => void, run: () => void) {
  flushSync(close);
  // After `settle`, which the close has just queued.
  queueMicrotask(() => {
    if (going) waiting.push(run);
    else run();
  });
}

export function useBackLayer(
  open: boolean,
  onBack: () => void,
  /** Outside `BackLayers` too: for the sheet that provides it. */
  always = false,
) {
  const inside = React.useContext(BackLayers);
  const active = open && (inside || always);
  const latest = React.useRef(onBack);
  latest.current = onBack;

  React.useEffect(() => {
    if (!active) return;
    if (!listening) {
      listening = true;
      // Capture, so this hears it before the router does.
      window.addEventListener("popstate", onPopState, true);
    }

    const layer: Layer = {
      close: () => latest.current(),
      href: window.location.href,
    };
    layers.push(layer);
    settle();

    return () => {
      const at = layers.indexOf(layer);
      // Already gone: Back is what closed it.
      if (at === -1) return;
      layers.splice(at, 1);
      if (window.location.href !== layer.href) {
        // The page moved on with the layer open. Its step is behind the new
        // page now, and going back would undo that.
        steps -= 1;
        return;
      }
      // Together, when two layers close at once: two separate steps back in
      // a row can be merged by the browser into one.
      queueMicrotask(settle);
    };
  }, [active]);
}
