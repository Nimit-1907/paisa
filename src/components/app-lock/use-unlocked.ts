"use client";

import * as React from "react";

import { APP_SHELL_ID } from "@/components/app-lock/app-lock-guard";

/**
 * True once the app is not behind the lock, and from then on.
 *
 * A page is mounted under the lock's cover in a new tab. One that opens
 * something by itself waits for this, or it would open behind the PIN.
 * The guard keeps the shell inert while it covers it; the layout renders it
 * that way when there is a lock, so this never sees it open too early.
 */
export function useUnlocked(): boolean {
  const [unlocked, setUnlocked] = React.useState(false);

  React.useEffect(() => {
    const shell = document.getElementById(APP_SHELL_ID);
    if (!shell?.inert) {
      setUnlocked(true);
      return;
    }
    const observer = new MutationObserver(() => {
      if (shell.inert) return;
      observer.disconnect();
      setUnlocked(true);
    });
    observer.observe(shell, { attributeFilter: ["inert"] });
    return () => observer.disconnect();
  }, []);

  return unlocked;
}
