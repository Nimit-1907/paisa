"use client";

import * as React from "react";

import { Amount } from "@/components/shared/amount";

/** Longer than the last digit takes, whatever the figure's length. */
const MS = 600;

/**
 * A headline figure whose digits roll into place when it changes: a save, or
 * another period. It never rolls on arrival.
 */
export function RollingAmount({
  value,
  compact = false,
}: {
  value: string;
  compact?: boolean;
}) {
  const [turn, setTurn] = React.useState<{
    value: string;
    from: string | null;
    count: number;
  }>({ value, from: null, count: 0 });
  // In the same render, so the new figure is never on screen before its roll.
  if (turn.value !== value) {
    setTurn({ value, from: turn.value, count: turn.count + 1 });
  }

  // Plain text again once it has settled.
  React.useEffect(() => {
    if (turn.from === null) return;
    const timer = window.setTimeout(
      () => setTurn((now) => ({ ...now, from: null })),
      MS,
    );
    return () => window.clearTimeout(timer);
  }, [turn.count, turn.from]);

  return (
    <Amount
      key={turn.count}
      value={BigInt(turn.value)}
      from={turn.from === null ? undefined : BigInt(turn.from)}
      whole
      compact={compact}
    />
  );
}
