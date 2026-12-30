"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

import { animateOnceDrawn, wantsLessMotion } from "@/lib/motion";
import {
  inkPath,
  rememberShape,
  type Shape,
  shapeOf,
  takeShape,
} from "@/lib/screen-shape";

const SWEEP_MS = 480;

/** By now the screen that arrived has stopped moving. */
const SETTLED_MS = 700;

const never = () => () => {};

/**
 * Loading shapes that hand over to what they stood for.
 *
 * They are the screen as it was last time, or `children` the first time.
 * When the screen arrives they stay on top for half a second as a picture,
 * and a light passes down it, wiping them off the real thing. The screen is
 * there and can be tapped from the first moment.
 */
export function Handoff({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const path = usePathname();
  const shape = React.useSyncExternalStore(
    never,
    () => shapeOf(path),
    () => null,
  );
  // Turned on its side, or a bigger window: the first shape again.
  const [width, setWidth] = React.useState<number | null>(null);

  React.useLayoutEffect(() => {
    const node = ref.current;
    const root = node?.closest("[data-ground]");
    if (!node || !root) return;
    setWidth(Math.round(root.getBoundingClientRect().width));

    return () => {
      const box = node.getBoundingClientRect();
      if (box.height === 0) return;
      const picture = node.cloneNode(true) as HTMLElement;
      queueMicrotask(() => {
        // Left for somewhere else while it was still loading.
        if (window.location.pathname !== path || !screenNow()) return;
        if (!wantsLessMotion()) sweep(picture, box);
        window.setTimeout(() => remember(path, box.top), SETTLED_MS);
      });
    };
  }, [path]);

  const known = shape && (width === null || width === shape.width);
  return (
    <div ref={ref} data-handoff="">
      {known ? <Drawn shape={shape} /> : children}
    </div>
  );
}

const screenNow = () => document.querySelector("main [data-ground]");

function remember(path: string, top: number) {
  const root = screenNow();
  if (
    !root ||
    window.location.pathname !== path ||
    window.scrollY > 0 ||
    document.querySelector("main [data-handoff], [role=dialog]")
  ) {
    return;
  }
  const shape = takeShape(root, top);
  if (shape) rememberShape(path, shape);
}

/** The cards, the hairlines, and everything on them as one piece of ink. */
function Drawn({ shape }: { shape: Shape }) {
  const height = Math.max(...shape.pieces.map(([, , y, , h]) => y + h));
  const at = ([, x, y, w, h, r]: Shape["pieces"][number]) => ({
    left: x,
    top: y,
    width: w,
    height: h,
    borderRadius: r,
  });
  const only = (kind: string) =>
    shape.pieces.filter((piece) => piece[0] === kind);

  return (
    <div
      aria-hidden="true"
      className="relative -mx-4 overflow-hidden lg:-mx-6"
      style={{ height }}
    >
      {only("card").map((piece, index) => (
        <div key={index} className="panel absolute" style={at(piece)} />
      ))}
      {only("line").map((piece, index) => (
        <div key={index} className="bg-hairline absolute" style={at(piece)} />
      ))}
      <div
        className="shine bg-surface-muted absolute! inset-0"
        style={{ clipPath: `path("${inkPath(shape.pieces)}")` }}
      />
    </div>
  );
}

function sweep(picture: HTMLElement, box: DOMRect) {
  const cover = document.createElement("div");
  cover.className = "handoff on-ground";
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    // To the bottom of the window: nothing under it shows before its turn.
    height: `${window.innerHeight - box.top}px`,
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
  const height = window.innerHeight - box.top;
  animateOnceDrawn(
    light,
    [{ transform: "translateY(0)" }, { transform: `translateY(${height}px)` }],
    timing,
  );
  const wipe = animateOnceDrawn(
    cover,
    [{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(100% 0 0 0)" }],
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
