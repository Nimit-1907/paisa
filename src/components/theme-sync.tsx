"use client";

import * as React from "react";

import { useTheme } from "next-themes";
import { toast } from "@/lib/toast";

import { wipeTheme } from "@/lib/theme-wipe";

import { setThemePreference } from "@/actions/profile";

export type ThemeChoice = "light" | "dark" | "system";

/**
 * Picks a theme and keeps it: on screen now, and on the profile so the next
 * device signed in to starts from it too.
 *
 * next-themes keeps its own copy in localStorage, which is per device. Any
 * control that changed only that copy left the profile behind, and the
 * profile is what a new device (or cleared storage) reads.
 */
export function useSavedTheme() {
  const { theme, resolvedTheme, setTheme } = useTheme();

  const choose = React.useCallback(
    (value: ThemeChoice, from?: Element | null) => {
      wipeTheme(value, () => setTheme(value), from);
      void setThemePreference(value)
        .then((result) => {
          if (!result.ok) toast.error(result.error);
        })
        .catch(() => {
          toast.error("Could not save the theme. Check your connection.");
        });
    },
    [setTheme],
  );

  return { theme, resolvedTheme, choose };
}

/**
 * Settles the device's theme and the profile's once, on mount.
 *
 * - the profile holds a choice (light, dark or system): apply it here;
 * - the profile holds none (null): keep this device's light or dark, if it
 *   has one, and save it. That is a choice made with the sidebar or the
 *   palette before they saved, and resetting it would undo it.
 *
 * Only on mount: after that the controls that change the device's copy save
 * it too, so the two cannot drift apart again.
 */
export function ThemeSync({ saved }: { saved: ThemeChoice | null }) {
  const { theme, setTheme } = useTheme();
  const settled = React.useRef(false);

  React.useEffect(() => {
    // `theme` is undefined until next-themes has read localStorage.
    if (settled.current || theme === undefined) return;
    // Settled even when the two already agree: a later toggle re-runs this
    // effect with the old `saved`, and must not be undone by it.
    settled.current = true;
    if (theme === saved) return;

    if (saved !== null) {
      setTheme(saved);
    } else if (theme === "light" || theme === "dark") {
      void setThemePreference(theme).catch(() => {
        // Nothing to tell anyone: the screen is already right, and the next
        // load tries again.
      });
    }
  }, [theme, saved, setTheme]);

  return null;
}
