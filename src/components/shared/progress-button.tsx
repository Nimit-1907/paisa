"use client";

import * as React from "react";

import { Check } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type WorkState = "idle" | "working" | "done";

/** How long it says it is done before it is a button again. */
const DONE_MS = 1600;

/**
 * Runs something for a `ProgressButton`. The work answers whether it went
 * through: a failure goes straight back to the button, and says why itself.
 */
export function useWork(): [
  WorkState,
  (work: () => Promise<boolean>) => Promise<void>,
] {
  const [state, setState] = React.useState<WorkState>("idle");
  const timer = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const run = React.useCallback(async (work: () => Promise<boolean>) => {
    window.clearTimeout(timer.current);
    setState("working");
    let went = false;
    try {
      went = await work();
    } finally {
      setState(went ? "done" : "idle");
      if (went) {
        timer.current = window.setTimeout(() => setState("idle"), DONE_MS);
      }
    }
  }, []);

  return [state, run];
}

/**
 * How far along it is, behind the words on a button or on its own.
 *
 * Nobody can say how long the server will take, so there is no percentage:
 * it moves quickly, then slower, and only fills when the work is done.
 */
export function WorkFill({
  state,
  className,
}: {
  state: WorkState;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-state={state}
      className={cn("work-fill absolute inset-0 origin-left", className)}
    />
  );
}

/** A button that is its own progress bar, then says it is done. */
export function ProgressButton({
  state,
  icon,
  label,
  working,
  done,
  disabled,
  onClick,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "children" | "asChild"> & {
  state: WorkState;
  icon?: React.ReactNode;
  label: string;
  /** "Downloading". */
  working: string;
  /** "Downloaded". */
  done: string;
}) {
  const busy = state !== "idle";

  return (
    <Button
      {...props}
      // Not `disabled` while it works: that fades it, and drops the focus.
      disabled={disabled && !busy}
      aria-disabled={busy || undefined}
      aria-busy={state === "working" || undefined}
      onClick={(event) => {
        if (!busy) onClick?.(event);
      }}
      className={cn("relative overflow-hidden", className)}
    >
      <WorkFill state={state} className="bg-black/20 dark:bg-white/25" />
      <span className="relative flex items-center gap-2">
        {state === "done" ? (
          <Check className="size-4" aria-hidden="true" />
        ) : state === "idle" ? (
          icon
        ) : null}
        {state === "working" ? working : state === "done" ? done : label}
      </span>
      <span role="status" className="sr-only">
        {state === "done" ? done : null}
      </span>
    </Button>
  );
}
