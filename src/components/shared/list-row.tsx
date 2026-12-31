"use client";

import * as React from "react";

import Link from "next/link";

import type { Icon } from "@/components/icons";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useHold } from "@/hooks/use-hold";
import {
  dragSwipe,
  settleSwipe,
  SWIPE_ACTION_WIDTH,
  SWIPE_STRETCH,
  swipeSlot,
} from "@/lib/swipe";
import { cn } from "@/lib/utils";

/** One thing a row can do to itself. */
export type RowAction = {
  label: string;
  icon: Icon;
  onAction: () => void;
  tone?: "default" | "destructive";
};

/** Pixels of movement before the gesture decides which axis it is on. */
const AXIS_LOCK = 8;

type ListRowProps = {
  /** The coloured circle, badge or avatar on the left. */
  leading?: React.ReactNode;
  title: React.ReactNode;
  /** A small icon after the title: "repeats", "paused". */
  titleBadge?: React.ReactNode;
  /** The quieter second line: a note, an account, a frequency. */
  subtitle?: React.ReactNode;
  /** Right-aligned: almost always an amount. */
  trailing?: React.ReactNode;
  /** A smaller line under the trailing figure. */
  trailingMeta?: React.ReactNode;

  href?: string;
  onClick?: () => void;
  /** Highlighted as the row the right-hand pane is showing. */
  selected?: boolean;
  /**
   * Picked in a selection: said as `aria-pressed`, so the row reads as a
   * toggle rather than a link to its detail.
   */
  pressed?: boolean;
  /** Still saving: dimmed and inert. */
  pending?: boolean;
  /** Briefly tinted, the row that just arrived. */
  highlight?: boolean;

  /**
   * Revealed by swiping left (sits against the right edge). One action, or
   * several side by side, the first nearest the edge.
   */
  swipeLeft?: RowAction | RowAction[];
  /** Revealed by swiping right (sits against the left edge). */
  swipeRight?: RowAction | RowAction[];
  /**
   * The one button a row may carry, under its figure: "Mark paid". The
   * figure moves up beside the title to make room for it.
   */
  action?: React.ReactNode;
  /** Right-click and long-press menu. */
  menu?: RowAction[];
  /** Shown on hover where there is a real pointer. Never the only route. */
  hoverActions?: React.ReactNode;
  /** 56px rather than 64, for a list read as a ledger. Still over 44. */
  dense?: boolean;
  /** A little side room on a wide screen, where a row can be the open one. */
  inset?: boolean;
  /** The title may take a second line rather than be cut. */
  wrap?: boolean;
  /** The quiet line may too, where every word of it is needed. */
  wrapSubtitle?: boolean;
  /**
   * Held under a finger, in place of the menu, which a mouse still has. For
   * a list that picks several at once: holding one is how that starts.
   */
  onHold?: () => void;

  className?: string;
};

/**
 * One row, everywhere.
 *
 * Records, accounts, categories, rules and budgets had each grown their own
 * row: different heights, different gaps, three ideas of where the second
 * line goes. This is that anatomy once, circle, title, quiet second line,
 * figure on the right, so the eye only has to learn it on the first screen.
 *
 * Every action on a row is reachable three ways, because each route excludes
 * somebody: a swipe (thumb), a long-press or right-click menu (thumb or
 * mouse, and the only one that announces itself), and, where the screen has
 * the width for it, buttons on hover. Nothing lives *only* behind a gesture,
 * which is the rule that keeps the gesture a shortcut rather than a secret.
 */
export function ListRow({
  leading,
  title,
  titleBadge,
  subtitle,
  trailing,
  trailingMeta,
  href,
  onClick,
  selected = false,
  pressed,
  pending = false,
  highlight = false,
  swipeLeft,
  swipeRight,
  action,
  menu,
  hoverActions,
  dense = false,
  wrap = false,
  wrapSubtitle = false,
  inset = false,
  onHold,
  className,
}: ListRowProps) {
  const [offset, setOffset] = React.useState(0);
  const drag = React.useRef<{
    startX: number;
    startY: number;
    axis: "none" | "x" | "y";
    base: number;
  } | null>(null);

  const hold = useHold(() => onHold?.());
  const shell = React.useRef<HTMLDivElement>(null);
  const touched = React.useRef(false);

  const leftActions = toList(swipeRight);
  const rightActions = toList(swipeLeft);
  const counts = { left: leftActions.length, right: rightActions.length };
  const leftOpen = settleSwipe(offset, counts) > 0;
  const rightOpen = settleSwipe(offset, counts) < 0;
  const parked = leftOpen || rightOpen;

  // One row open at a time: a touch anywhere else, or a scroll, shuts it.
  React.useEffect(() => {
    if (!parked) return;
    const shut = (event: Event) => {
      if (event.type === "scroll" && drag.current) return;
      if (
        event.type === "pointerdown" &&
        shell.current?.contains(event.target as Node)
      ) {
        return;
      }
      drag.current = null;
      setOffset(0);
    };
    const options = { capture: true, passive: true };
    document.addEventListener("pointerdown", shut, options);
    document.addEventListener("scroll", shut, options);
    return () => {
      document.removeEventListener("pointerdown", shut, options);
      document.removeEventListener("scroll", shut, options);
    };
  }, [parked]);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    touched.current = event.pointerType !== "mouse";
    if (onHold && touched.current && !pending) {
      hold.handlers.onPointerDown(event);
      // Or the menu around the row would open on the same hold.
      event.stopPropagation();
    }
    // A mouse has the hover buttons and the right-click menu; the gesture is
    // for thumbs, and a click-drag with one is almost always a text
    // selection.
    if (pending || event.pointerType === "mouse") {
      drag.current = null;
      return;
    }
    if (!swipeLeft && !swipeRight) return;

    drag.current = {
      startX: event.clientX,
      startY: event.clientY,
      axis: "none",
      base: settleSwipe(offset, counts),
    };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    hold.handlers.onPointerMove(event);
    const state = drag.current;
    if (!state) return;

    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;

    if (state.axis === "none") {
      if (Math.abs(dx) < AXIS_LOCK && Math.abs(dy) < AXIS_LOCK) return;
      // Whichever direction won the first few pixels keeps the gesture. This
      // is what stops a swipe from fighting the list's scroll.
      state.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (state.axis === "y") {
        drag.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }

    setOffset(dragSwipe(state.base, dx, counts));
  }

  function onPointerUp() {
    hold.handlers.onPointerUp();
    if (!drag.current) return;
    drag.current = null;
    setOffset((current) => settleSwipe(current, counts));
  }

  /**
   * A cancelled pointer is not a decision.
   *
   * The browser cancels when something else takes the gesture over, the
   * back-swipe at the screen edge, a scroll that won after all. Treating that
   * as a release would park a Delete button open because the user tried to go
   * back, so it returns to where the gesture started instead.
   */
  function onPointerCancel() {
    hold.handlers.onPointerCancel();
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    setOffset(state.base);
  }

  function close() {
    setOffset(0);
  }

  const body = (
    <span
      className={cn(
        "flex w-full items-center gap-3 pr-(--row-r,0px) pl-(--row-l,0px) text-left",
        dense ? "min-h-14 py-1" : "min-h-16 py-2",
        // Room for the button under the figure, however short the words.
        action && "min-h-[86px]",
        inset &&
          "lg:pr-[calc(var(--row-r,0px)+12px)] lg:pl-[calc(var(--row-l,0px)+12px)]",
      )}
    >
      {leading ? <span className="shrink-0">{leading}</span> : null}

      <span className={cn("min-w-0 flex-1", action && "self-start")}>
        <span className="flex items-center gap-1">
          <span
            className={cn(
              "text-base font-semibold",
              wrap
                ? "line-clamp-2 leading-snug text-pretty break-words"
                : "truncate",
            )}
          >
            {title}
          </span>
          {titleBadge}
          {action ? (
            <span className="ml-auto shrink-0 self-start pl-2 text-base leading-snug font-semibold">
              {trailing}
            </span>
          ) : null}
        </span>
        {subtitle ? (
          <span
            className={cn(
              "text-text-secondary text-sm",
              wrapSubtitle
                ? "line-clamp-2 break-words"
                : "flex items-center gap-1 truncate",
              // The button's room.
              action && "mt-0.5 mr-28",
              // Not with the clamp, which needs a display of its own.
              action && !wrapSubtitle && "block",
            )}
          >
            {typeof subtitle === "string" && !wrapSubtitle ? (
              <span className="truncate">{subtitle}</span>
            ) : (
              subtitle
            )}
          </span>
        ) : null}
      </span>

      {!action && (trailing || trailingMeta) ? (
        <span className="shrink-0 text-right">
          {trailing ? (
            <span className="block text-base font-semibold">{trailing}</span>
          ) : null}
          {trailingMeta ? (
            <span className="text-text-secondary mt-0.5 block text-sm">
              {trailingMeta}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );

  const interactiveClass = cn(
    "hoverable:bg-surface block w-full text-left   ",
    // Colour only, never a transform: a row that shrinks under the thumb
    // drags the whole list with it.
    "duration-[120ms] ease-[cubic-bezier(0.2,0,0,1)] transition-colors motion-reduce:transition-none",
    "active:bg-surface",
    selected && "bg-accent-soft hoverable:bg-accent-soft",
    // The accent, washing out over 1.8s: it leads the eye to the new row
    // without asking anything of it, and leaves no colour behind. A
    // keyframe rather than a class that is later removed, because a
    // transition only runs on the *second* render and the row is new.
    highlight && "row-highlight motion-reduce:animate-none",
  );

  const interactive =
    href && !parked ? (
      <Link
        href={href}
        aria-current={selected ? "true" : undefined}
        className={interactiveClass}
      >
        {body}
      </Link>
    ) : (
      <button
        type="button"
        disabled={pending}
        // Said, not only shaded: the row whose detail is on show.
        aria-current={selected ? "true" : undefined}
        aria-pressed={pressed}
        onClick={() => {
          if (hold.wasHeld()) return;
          // A parked row has a button showing; the first tap puts it away
          // rather than opening whatever is underneath.
          if (parked) {
            close();
            return;
          }
          onClick?.();
        }}
        className={interactiveClass}
      >
        {body}
      </button>
    );

  const row = (
    <div
      ref={shell}
      // Out to the card's edges, by the room the card says it leaves
      // (`--row-l`, `--row-r`), and the words back in by as much. So a
      // button fills to the edge, and the figure keeps clear of it.
      className={cn(
        "bg-background group relative -mr-(--row-r,0px) -ml-(--row-l,0px) overflow-hidden",
        className,
      )}
    >
      {/*
        No swipe layers behind a row that is still being saved.

        A pending row is dimmed to 60%, and dimming an opaque row shows
        whatever is painted under it, which here is Edit on one side and Delete
        on the other, both printed through the row for as long as
        the save takes. The row cannot be swiped while pending anyway.
      */}
      {leftActions.length > 0 && !pending ? (
        <SwipeActions
          actions={leftActions}
          side="left"
          open={leftOpen}
          pulled={offset}
          held={drag.current !== null}
          onDone={close}
        />
      ) : null}
      {rightActions.length > 0 && !pending ? (
        <SwipeActions
          actions={rightActions}
          side="right"
          open={rightOpen}
          pulled={-offset}
          held={drag.current !== null}
          onDone={close}
        />
      ) : null}

      <div
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        role="presentation"
        onContextMenu={(event) => {
          if (!onHold || !touched.current) return;
          event.preventDefault();
          event.stopPropagation();
        }}
        className={cn(
          "bg-background relative transition-transform",
          // Sideways is the row's, up and down the page's. Without it the
          // browser takes the finger back a few pixels into a swipe.
          (swipeLeft || swipeRight) && "touch-pan-y",
          drag.current && "transition-none",
          onHold && "select-none [-webkit-touch-callout:none]",
          pending && "opacity-60",
        )}
      >
        {interactive}

        {action ? (
          <div className="absolute right-(--row-r,0px) bottom-2">{action}</div>
        ) : null}

        {hoverActions ? (
          // Only where there is a pointer to hover with, and only as a
          // duplicate of what the menu already offers.
          <div className="absolute inset-y-0 right-2 hidden items-center gap-1 group-hover:flex focus-within:flex max-lg:!hidden">
            {hoverActions}
          </div>
        ) : null}
      </div>

      {/* Beside a date, the words fade out before they reach it. */}
      {offset < 0 ? (
        <span
          aria-hidden="true"
          className="from-background pointer-events-none absolute inset-y-0 left-0 w-(--row-fade,0px) bg-linear-to-r from-30% to-transparent"
        />
      ) : null}
    </div>
  );

  if (!menu?.length) return row;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={pending}>
        {row}
      </ContextMenuTrigger>
      <ContextMenuContent>
        {menu.map((item) => (
          <ContextMenuItem
            key={item.label}
            tone={item.tone}
            onSelect={item.onAction}
          >
            <item.icon aria-hidden="true" />
            {item.label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}

function toList(actions: RowAction | RowAction[] | undefined): RowAction[] {
  if (!actions) return [];
  return Array.isArray(actions) ? actions : [actions];
}

/**
 * The buttons a swipe uncovers, against one edge, the first action nearest
 * it. They spread and stretch with the row as it is pulled off them.
 */
function SwipeActions({
  actions,
  side,
  open,
  pulled,
  held,
  onDone,
}: {
  actions: RowAction[];
  side: "left" | "right";
  open: boolean;
  /** How far the row is off them. */
  pulled: number;
  /** Under a finger: they follow it, with no easing of their own. */
  held: boolean;
  onDone: () => void;
}) {
  const away = side === "left" ? 1 : -1;
  const move = cn(
    "transition-transform motion-reduce:transition-none",
    held && "transition-none",
  );
  return (
    <div data-behind="">
      {actions.map((action, index) => {
        const { at, middle, size } = swipeSlot(pulled, actions.length, index);
        const Icon = action.icon;
        return (
          <button
            key={action.label}
            type="button"
            tabIndex={open ? 0 : -1}
            aria-hidden={!open}
            onClick={() => {
              onDone();
              action.onAction();
            }}
            className={cn(
              "absolute inset-y-0 text-sm font-semibold",
              side === "left"
                ? "left-0 rounded-l-(--row-corner,0px)"
                : "right-0",
              action.tone === "destructive"
                ? "bg-expense-soft text-expense"
                : "bg-accent-soft text-accent",
              move,
            )}
            style={{
              // Wide enough to be pulled too far. The next one covers the rest.
              width: SWIPE_ACTION_WIDTH + SWIPE_STRETCH,
              transform: `translateX(${away * at}px)`,
            }}
          >
            <span
              className={cn(
                "absolute inset-y-0 flex w-[88px] flex-col items-center justify-center gap-0.5",
                side === "left" ? "left-0" : "right-0",
                move,
              )}
              style={{
                transform: `translateX(${away * (middle - SWIPE_ACTION_WIDTH / 2)}px) scale(${size})`,
              }}
            >
              <Icon className="size-5" aria-hidden="true" />
              {action.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
