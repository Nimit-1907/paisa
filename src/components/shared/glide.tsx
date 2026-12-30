"use client";

import * as React from "react";

import { type Box, glidePath } from "@/lib/glide";
import { animateOnceDrawn, wantsLessMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Where each group's chosen pill was, for the one taking over from it. */
const left = new Map<string, Box>();

/**
 * The look of the chosen one of several, sliding over from the last.
 *
 * Drawn inside whichever is chosen, so it is right before any JavaScript has
 * run and needs no measuring to sit still. When the choice moves, the new one
 * starts from where the old one was.
 *
 * The group needs `isolate`, each option `relative`, and what is written on
 * it `relative z-10`, or the pill would pass over the words.
 */
export function Glide({
  group,
  className,
}: {
  /** The same for every option it can slide between. */
  group: string;
  className?: string;
}) {
  const ref = React.useRef<HTMLSpanElement>(null);

  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const from = left.get(group);
    left.delete(group);
    const to = node.getBoundingClientRect();

    if (from && to.width > 0 && !wantsLessMotion()) {
      const moved =
        Math.abs(from.left - to.left) > 1 || Math.abs(from.top - to.top) > 1;
      if (moved) {
        // The same size on both ends only has to move and stretch, which the
        // browser does without laying anything out: smooth while a screen
        // loads. Otherwise its real size changes, or its corners would bend.
        const scale =
          Math.abs(from.width - to.width) < 2 &&
          Math.abs(from.height - to.height) < 2;
        animateOnceDrawn(
          node,
          glidePath(from, to).map((box) => {
            const move = `translate(${box.left - to.left}px, ${box.top - to.top}px)`;
            return scale
              ? {
                  transform: `${move} scale(${box.width / to.width}, ${box.height / to.height})`,
                }
              : {
                  transform: move,
                  width: `${box.width}px`,
                  height: `${box.height}px`,
                };
          }),
          { duration: 340, easing: "linear" },
        );
      }
    }

    return () => {
      const { left: x, top: y, width, height } = node.getBoundingClientRect();
      left.set(group, { left: x, top: y, width, height });
      // Only for one that takes over in this same update.
      queueMicrotask(() => left.delete(group));
    };
  }, [group]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 z-0 origin-top-left rounded-[inherit]",
        className,
      )}
    />
  );
}
