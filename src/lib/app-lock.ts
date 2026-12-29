import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";

import { getClaimedUser, getSessionUser } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

/**
 * The app lock, server side. See supabase/migrations/*_app_lock.sql for the
 * rules; this file only carries the browser's token between the cookie and
 * the database.
 */

/** httpOnly: the page's own scripts never see the token. */
export const UNLOCK_COOKIE = "paisa-unlock";

export type AppLockState =
  | { state: "off" }
  | {
      state: "open" | "fresh" | "locked" | "signed_out";
      length: number;
      /** Signed in within ten minutes: the PIN can change without the old one. */
      recent: boolean;
    };

const STATES = new Set(["open", "fresh", "locked", "signed_out"]);

export function readLockState(value: Json | null): AppLockState {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const state = value.state;
    if (state === "off") return { state: "off" };
    if (typeof state === "string" && STATES.has(state)) {
      return {
        state: state as "open" | "fresh" | "locked" | "signed_out",
        length: typeof value.length === "number" ? value.length : 4,
        recent: value.recent === true,
      };
    }
  }
  // Unreadable is locked, not off: a lock that fails open is no lock.
  return { state: "locked", length: 4, recent: false };
}

export async function unlockToken(): Promise<string | undefined> {
  return (await cookies()).get(UNLOCK_COOKIE)?.value;
}

/**
 * This browser's lock state. Using it counts as activity, so a page load
 * keeps an open browser open.
 *
 * A failed query throws, to the error page: reading it as "off" would let a
 * hiccup open a locked app, and reading it as "locked" would ask somebody
 * who never set a PIN for one.
 */
export const getAppLockState = cache(async (): Promise<AppLockState> => {
  // Signed out: nothing to lock, and the layout sends them to sign in.
  if (!(await getClaimedUser())) return { state: "off" };

  const supabase = await createClient();
  const token = await unlockToken();
  const [user, { data, error }] = await Promise.all([
    getSessionUser(),
    supabase.rpc("app_lock_state", token ? { p_token: token } : {}),
  ]);
  if (!user) return { state: "off" };
  if (error) {
    throw new Error(`Could not check the app lock: ${error.message}`);
  }
  return readLockState(data);
});

/**
 * For the download routes, which sit outside the app's layout and so outside
 * its lock screen: a locked browser cannot fetch the data by URL either.
 */
export async function appLocked(): Promise<boolean> {
  const { state } = await getAppLockState();
  return state === "locked" || state === "signed_out";
}

export const LOCKED_RESPONSE = {
  body: { error: "Paisa is locked. Open it and enter your PIN first." },
  init: { status: 423 },
} as const;
