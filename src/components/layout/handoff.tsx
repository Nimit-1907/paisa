"use client";

import * as React from "react";

import { wantsLessMotion } from "@/lib/motion";

/** Later than this it is another screen, not the one that was loading. */
const SWEEP_MS = 520;

/**
 * Loading shapes that hand over to what they stood for.
 *
 * When the screen arrives, its shapes stay on top for half a second as a
 * picture and a light passes over, wiping them off the real thing. The screen
 * is there and can be tapped from the first moment.
 */
export function Handoff({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const path = window.location.pathname;

    return () => {
      const box = node.getBoundingClientRect();
      if (wantsLessMotion() || box.height === 0) return;
      const picture = node.cloneNode(true) as HTMLElement;
      queueMicrotask(() => {
        // Left for somewhere else while it was still loading.
        if (
          window.location.pathname !== path ||
          !document.querySelector("main")
        ) {
          return;
        }
        sweep(picture, box);
      });
    };
  }, []);

  return <div ref={ref}>{children}</div>;
}

function sweep(picture: HTMLElement, box: DOMRect) {
  const cover = document.createElement("div");
  cover.className = "handoff on-ground";
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${Math.min(box.height, window.innerHeight - box.top)}px`,
  });
  const light = document.createElement("div");
  light.className = "handoff-light";
  cover.append(picture, light);
  document.body.append(cover);

  const timing = {
    duration: SWEEP_MS,
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    fill: "forwards" as const,
  };
  // The light runs along the edge that uncovers the screen.
  light.animate(
    [
      { transform: "translateX(0)" },
      { transform: `translateX(${box.width}px)` },
    ],
    timing,
  );
  const wipe = cover.animate(
    [{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 0 100%)" }],
    timing,
  );

  // It is fixed to the window, so a scroll would leave it behind.
  const remove = () => {
    window.removeEventListener("scroll", remove);
    cover.remove();
  };
  window.addEventListener("scroll", remove, { passive: true, once: true });
  wipe.finished.then(remove, remove);
}
