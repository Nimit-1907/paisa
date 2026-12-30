"use client";

import * as React from "react";

import { isLeaving, isReturning } from "@/lib/leaving";
import { wantsLessMotion } from "@/lib/motion";

const EASING = "cubic-bezier(0.2, 0, 0, 1)";
const MS = 240;

/** Everything that gives a row its height, gone. */
const FLAT: Keyframe = {
  height: "0px",
  marginBlock: "0px",
  paddingBlock: "0px",
  opacity: 0,
};

/** The fold a row is inside, for the two not to open one after the other. */
const Outer = React.createContext<React.RefObject<boolean> | null>(null);

/**
 * A row that folds away when it is deleted, and opens again on Undo.
 *
 * Whoever deletes calls `willLeave` first (`lib/leaving.ts`); a row that goes
 * for any other reason, a filter or another month, just goes. The real row is
 * already out of the page when it folds: what is seen is a picture of it,
 * which nothing can tap and nothing waits for.
 */
export function FoldRow({
  ids,
  as: Tag = "li",
  children,
  ...rest
}: {
  /** What the row shows. A day's card has every record of that day. */
  ids: string | string[];
  as?: "li" | "div" | "section";
} & React.HTMLAttributes<HTMLElement>) {
  const ref = React.useRef<HTMLElement>(null);
  const outer = React.useContext(Outer);
  const settled = React.useRef(false);
  const mine = React.useRef<string[]>([]);
  mine.current = typeof ids === "string" ? [ids] : ids;

  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    // Inside a day that is itself just opening, that is movement enough.
    const alone = outer === null || outer.current;
    settled.current = true;
    if (alone && isReturning(mine.current) && !wantsLessMotion()) {
      open(node);
    }
    return () => {
      settled.current = false;
      if (isLeaving(mine.current) && !wantsLessMotion()) fold(node);
    };
  }, [outer]);

  return (
    <Outer.Provider value={settled}>
      <Tag ref={ref as React.RefObject<never>} {...rest}>
        {children}
      </Tag>
    </Outer.Provider>
  );
}

/** Called while the row is on its way out, still in its place. */
function fold(node: HTMLElement) {
  const list = node.parentNode;
  const height = node.getBoundingClientRect().height;
  if (!list || height === 0) return;
  const after: ChildNode[] = [];
  for (let next = node.nextSibling; next; next = next.nextSibling) {
    after.push(next);
  }
  const picture = node.cloneNode(true) as HTMLElement;

  queueMicrotask(() => {
    // The whole list went, or the row is still there.
    if (!list.isConnected || node.isConnected) return;
    picture.setAttribute("aria-hidden", "true");
    picture.inert = true;
    picture.removeAttribute("data-day");
    picture.style.overflow = "hidden";
    list.insertBefore(
      picture,
      after.find((next) => next.parentNode === list) ?? null,
    );
    picture
      .animate([{ height: `${height}px` }, FLAT], {
        duration: MS,
        easing: EASING,
        fill: "forwards",
      })
      .finished.catch(() => undefined)
      .finally(() => picture.remove());
  });
}

function open(node: HTMLElement) {
  const { height } = node.getBoundingClientRect();
  node.animate(
    [
      { ...FLAT, overflow: "hidden" },
      { height: `${height}px`, overflow: "hidden" },
    ],
    { duration: MS, easing: EASING },
  );
}
