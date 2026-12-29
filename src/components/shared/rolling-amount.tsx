"use client";

import * as React from "react";

import { Amount } from "@/components/shared/amount";

const MS = 650;

/**
 * A headline figure that counts to its new value when it changes: a save, or
 * another period. It never counts on arrival.
 */
export function RollingAmount({
  value,
  compact = false,
}: {
  value: string;
  compact?: boolean;
}) {
  const [shown, setShown] = React.useState(value);
  const latest = React.useRef(value);

  React.useEffect(() => {
    const from = Number(latest.current);
    const to = Number(value);
    if (
      from === to ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      latest.current = value;
      setShown(value);
      return;
    }

    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, Math.max(0, (now - start) / MS));
      const next =
        part < 1
          ? String(Math.round(from + (to - from) * (1 - (1 - part) ** 3)))
          : value;
      latest.current = next;
      setShown(next);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <Amount value={BigInt(shown)} whole compact={compact} />;
}
