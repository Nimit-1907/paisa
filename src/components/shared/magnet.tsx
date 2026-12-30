"use client";

import * as React from "react";

import { wantsLessMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** How far it leans at most, in pixels. */
const PULL = 6;

/**
 * Leans what is inside towards the mouse as it comes near.
 *
 * The space around it is this element's own padding. A label inside may lean
 * a little more with `magnet-label`. For a mouse alone: a finger is never
 * near a button, only on it.
 */
export function Magnet({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const inner = React.useRef<HTMLDivElement>(null);

  function lean(x: number, y: number) {
    inner.current?.style.setProperty("--pull-x", `${x.toFixed(1)}px`);
    inner.current?.style.setProperty("--pull-y", `${y.toFixed(1)}px`);
  }

  return (
    <div
      className={className}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || wantsLessMotion()) return;
        const box = event.currentTarget.getBoundingClientRect();
        lean(
          ((event.clientX - box.left) / box.width - 0.5) * 2 * PULL,
          ((event.clientY - box.top) / box.height - 0.5) * 2 * PULL,
        );
      }}
      onPointerLeave={() => lean(0, 0)}
    >
      <div ref={inner} className={cn("magnet")}>
        {children}
      </div>
    </div>
  );
}
