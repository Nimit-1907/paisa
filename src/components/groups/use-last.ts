"use client";

import * as React from "react";

/**
 * The value, or the last one there was. A dialog is still on the screen for
 * a moment after what it was about is cleared, and must not change its
 * words while it closes.
 */
export function useLast<T>(value: T | null): T | null {
  const [last, setLast] = React.useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}
