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
import { cn } from "@/lib/utils";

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
export function Handoff({
  path: coming,
  children,
}: {
  /** The screen on its way, where the address is not its own yet. */
  path?: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const here = usePathname();
  const path = coming ?? here;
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
      const page = root.getBoundingClientRect();
      if (box.height === 0) return;
      const picture = node.cloneNode(true) as HTMLElement;
      queueMicrotask(() => {
        // Left for somewhere else while it was still loading.
        if (window.location.pathname !== path || !screenNow()) return;
        if (!wantsLessMotion()) sweep(picture, box, page);
        // From the top of the page, however far it was scrolled while loading.
        const top = box.top - page.top;
        window.setTimeout(() => rememberScreen(path, top), SETTLED_MS);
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

/** Keeps the shape of the screen under `top`, if it is there to be seen. */
export function rememberScreen(path: string, top: number) {
  const root = screenNow();
  if (
    !root ||
    window.location.pathname !== path ||
    window.scrollY > 0 ||
    document.querySelector("main [data-handoff], [role=dialog]")
  ) {
    return;
  }
  // A long name is set smaller, so its header is not as tall as the one it
  // loaded under. Much higher up, and there are tabs between the two.
  const header = root.querySelector("header")?.getBoundingClientRect().bottom;
  const shift = Math.round((header ?? top) - top);
  const moved = shift > -24 ? shift : 0;
  const shape = takeShape(root, top + moved);
  if (shape) rememberShape(path, moved ? { ...shape, shift: moved } : shape);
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
  const heroes = only("hero");
  const within = ([, x, y]: Shape["pieces"][number]) =>
    heroes.some(
      ([, left, top, w, h]) =>
        x >= left && x < left + w && y >= top && y < top + h,
    );
  const ink = only("ink");
  const onHero = ink.filter(within);
  const rest = ink.filter((piece) => !within(piece));

  return (
    <div
      aria-hidden="true"
      className="relative -mx-4 overflow-hidden lg:-mx-6"
      style={{ height, marginTop: shape.shift }}
    >
      {only("card").map((piece, index) => (
        <div key={index} className="panel absolute" style={at(piece)} />
      ))}
      {heroes.map((piece, index) => (
        <div key={index} className="bg-hero absolute" style={at(piece)} />
      ))}
      {only("line").map((piece, index) => (
        <div key={index} className="bg-hairline absolute" style={at(piece)} />
      ))}
      <Ink pieces={rest} className="bg-surface-muted" />
      {/* A grey made for white cards is a hole in a violet one. */}
      <Ink
        pieces={onHero}
        className="bg-on-hero/25 [--shine:color-mix(in_oklab,var(--on-hero)_40%,transparent)]"
      />
    </div>
  );
}

/** One light passes over all of it. */
function Ink({
  pieces,
  className,
}: {
  pieces: Shape["pieces"];
  className: string;
}) {
  if (pieces.length === 0) return null;
  return (
    <div
      className={cn("shine absolute! inset-0", className)}
      style={{ clipPath: `path("${inkPath(pieces)}")` }}
    />
  );
}

function sweep(picture: HTMLElement, box: DOMRect, page: DOMRect) {
  const cover = document.createElement("div");
  cover.className = "handoff on-ground";
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, {
    // The gutters too: a row that runs off the side would show in them.
    left: `${page.left}px`,
    top: `${box.top}px`,
    width: `${page.width}px`,
    paddingInline: `${box.left - page.left}px`,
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
