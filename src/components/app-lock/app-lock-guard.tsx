"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { claimFreshUnlock, lockApp, touchAppLock } from "@/actions/app-lock";
import { BrandMark } from "@/components/shared/brand-mark";
import { LockScreen } from "@/components/app-lock/lock-screen";

/** Five minutes without a tap, a key or a scroll, and it locks. */
const IDLE_MS = 5 * 60 * 1000;
/** How often an active tab tells the server it is still in use. */
const TOUCH_MS = 60 * 1000;
/**
 * Set in this tab once it has been unlocked. A new tab, or the installed
 * app opened again, starts without it, so opening Paisa always asks.
 */
const TAB_KEY = "paisa.lock.tab";

/** The id the layout gives the app behind the lock, made inert while locked. */
export const APP_SHELL_ID = "app-shell";

function tabUnlocked(): boolean {
  try {
    return window.sessionStorage.getItem(TAB_KEY) === "1";
  } catch {
    return false;
  }
}

function markTab(unlocked: boolean) {
  try {
    if (unlocked) window.sessionStorage.setItem(TAB_KEY, "1");
    else window.sessionStorage.removeItem(TAB_KEY);
  } catch {
    // Private mode without storage: it asks on every load, which is safe.
  }
}

/**
 * Keeps an unlocked app honest: covers it after five idle minutes, and on
 * the first load of a new tab. The server already refuses to render a
 * locked browser's pages (the layout shows the lock screen instead); this
 * is for the app that is already on screen when the time runs out.
 *
 * Until it has read this tab's flag (that is, until hydration) it shows a
 * plain cover, so a new tab never flashes the screen it is about to hide.
 */
export function AppLockGuard({
  length,
  fresh = false,
}: {
  length: number;
  /** A sign-in in the last ten minutes: open, and spend that pass. */
  fresh?: boolean;
}) {
  const router = useRouter();
  const [locked, setLocked] = React.useState<boolean | null>(null);
  const lastActive = React.useRef(0);
  const lastTouch = React.useRef(0);

  /**
   * Idle: covers this tab and ends the browser's unlock on the server too,
   * so a reload in the minute before the server's own clock runs out still
   * gets the lock screen and not the page.
   */
  const lock = React.useCallback(() => {
    markTab(false);
    setLocked(true);
    void lockApp().catch((thrown: unknown) => {
      console.error("[app-lock]", thrown);
    });
  }, []);

  // First look: a fresh sign-in opens; a tab that was never unlocked asks.
  React.useEffect(() => {
    const now = Date.now();
    lastActive.current = now;
    lastTouch.current = now;

    if (fresh) {
      markTab(true);
      setLocked(false);
      void claimFreshUnlock().catch((thrown: unknown) => {
        console.error("[app-lock]", thrown);
      });
      return;
    }
    // A new tab only covers itself. Ending the unlock here would lock the
    // tab somebody is using next to it, for opening a link in a new one.
    setLocked(!tabUnlocked());
  }, [fresh]);

  // While open: count activity, tell the server now and then, lock when idle.
  React.useEffect(() => {
    if (locked !== false) return;

    function active() {
      const now = Date.now();
      if (now - lastActive.current >= IDLE_MS) {
        lock();
        return;
      }
      lastActive.current = now;
      if (now - lastTouch.current >= TOUCH_MS) {
        lastTouch.current = now;
        touchAppLock()
          .then((result) => {
            if (result.ok && !result.data.open) lock();
          })
          .catch((thrown: unknown) => console.error("[app-lock]", thrown));
      }
    }

    function check() {
      if (Date.now() - lastActive.current >= IDLE_MS) lock();
    }

    const events = [
      "pointerdown",
      "keydown",
      "wheel",
      "touchstart",
      "scroll",
    ] as const;
    for (const name of events) {
      window.addEventListener(name, active, { passive: true, capture: true });
    }
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 15 * 1000);

    return () => {
      for (const name of events) {
        window.removeEventListener(name, active, { capture: true });
      }
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [locked, lock]);

  // The app behind the cover takes no focus and no taps.
  React.useEffect(() => {
    const shell = document.getElementById(APP_SHELL_ID);
    if (!shell) return;
    shell.inert = locked !== false;
    return () => {
      shell.inert = false;
    };
  }, [locked]);

  const unlocked = React.useCallback(() => {
    markTab(true);
    const now = Date.now();
    lastActive.current = now;
    lastTouch.current = now;
    setLocked(false);
    // What changed while it was locked.
    router.refresh();
  }, [router]);

  if (locked === false) return null;

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto">
      {locked === null ? (
        <div className="bg-background flex min-h-dvh items-center justify-center">
          <BrandMark className="size-12" />
        </div>
      ) : (
        <LockScreen length={length} onUnlocked={unlocked} />
      )}
    </div>
  );
}

/**
 * The layout's answer for a locked browser: the lock screen and nothing
 * else, so the page was never rendered for it. Unlocking reloads the route.
 */
export function LockedApp({
  length,
  signedOut,
}: {
  length: number;
  signedOut: boolean;
}) {
  const router = useRouter();

  return (
    <LockScreen
      length={length}
      signedOut={signedOut}
      onUnlocked={() => {
        markTab(true);
        router.refresh();
      }}
    />
  );
}
