"use client";

import * as React from "react";

import { useHaptic } from "@/components/profile-provider";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

const HOLD_MS = 900;

/**
 * A button for what cannot be undone: held until it fills, or nothing
 * happens. Letting go early drains it.
 *
 * Holding is for a finger or a mouse, where a tap can be a slip. A key press
 * and a screen reader's own press are never that, so they do it at once, and
 * so does a tap for somebody who has asked for less motion.
 */
export function HoldButton({
  label,
  disabled = false,
  onConfirm,
  className,
  children,
}: {
  /** What it does, with a capital: "Delete". */
  label: string;
  disabled?: boolean;
  onConfirm: () => void;
  className?: string;
  /** Before the words: a spinner while it is being done. */
  children?: React.ReactNode;
}) {
  const plain = usePrefersReducedMotion();
  const buzz = useHaptic();
  const [holding, setHolding] = React.useState(false);
  const [early, setEarly] = React.useState(false);
  const timer = React.useRef(0);

  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  function start(event: React.PointerEvent) {
    if (plain || event.button !== 0) return;
    setEarly(false);
    setHolding(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      setHolding(false);
      buzz(20);
      onConfirm();
    }, HOLD_MS);
  }

  /**
   * Sliding off is how somebody changes their mind. A finger keeps sending
   * its moves to the button it came down on and never "leaves" it, so where
   * it is has to be asked.
   */
  function slide(event: React.PointerEvent<HTMLElement>) {
    if (!timer.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    ) {
      stop();
    }
  }

  function stop() {
    if (!timer.current) return;
    window.clearTimeout(timer.current);
    timer.current = 0;
    setHolding(false);
    setEarly(true);
  }

  const words =
    plain || children
      ? label
      : holding
        ? "Keep holding"
        : early
          ? "Hold longer"
          : `Hold to ${label.charAt(0).toLowerCase()}${label.slice(1)}`;

  return (
    <Button
      variant="destructive"
      size="main"
      // A name that stays put while the words on it change.
      aria-label={
        plain
          ? undefined
          : `Hold to ${label.charAt(0).toLowerCase()}${label.slice(1)}`
      }
      disabled={disabled}
      onPointerDown={start}
      onPointerMove={slide}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        // A finger's or a mouse's click counts its presses; one from a key
        // or a screen reader has none. In doubt, nothing is deleted.
        if (plain || event.detail === 0) onConfirm();
      }}
      className={cn("relative min-w-0 touch-none overflow-hidden", className)}
    >
      {children}
      {words}
      {/* The same words on solid red, uncovered from the left. */}
      <span
        aria-hidden="true"
        data-holding={holding || undefined}
        className="hold-fill bg-expense text-on-accent absolute inset-0 flex items-center justify-center"
      >
        {words}
      </span>
    </Button>
  );
}
