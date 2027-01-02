"use client";

import * as React from "react";

import { renewReminders } from "@/lib/reminders/device";

/** After the screen the person opened Paisa for has loaded. */
const RENEW_AFTER_MS = 4000;

/** Keeps this browser's bill reminders going: see `renewReminders`. */
export function ReminderKeeper({
  userId,
  publicKey,
}: {
  userId: string;
  publicKey: string;
}) {
  React.useEffect(() => {
    const later = window.setTimeout(() => {
      renewReminders(userId, publicKey).catch((thrown: unknown) =>
        console.error("[reminders]", thrown),
      );
    }, RENEW_AFTER_MS);
    return () => window.clearTimeout(later);
  }, [userId, publicKey]);

  return null;
}
