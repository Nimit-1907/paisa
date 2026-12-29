"use server";

import { cookies } from "next/headers";

import {
  type ActionResult,
  fail,
  failFromDb,
  ok,
  parseInput,
} from "@/lib/action-result";
import { UNLOCK_COOKIE, readLockState, unlockToken } from "@/lib/app-lock";
import {
  type RemovePinInput,
  type SetPinInput,
  removePinSchema,
  setPinSchema,
  unlockSchema,
} from "@/lib/schemas/app-lock";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

/**
 * What a PIN check came back with. `signedOut` means five wrong tries: the
 * PIN no longer opens anything until the person signs in again.
 */
export type PinOutcome =
  | { unlocked: true }
  | { unlocked: false; left: number }
  | { unlocked: false; signedOut: true };

type PinReply = {
  ok?: boolean;
  token?: string | null;
  left?: number;
  signed_out?: boolean;
};

function readReply(value: Json | null): PinReply {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as PinReply)
    : {};
}

async function keepToken(token: string | null | undefined) {
  if (!token) return;
  (await cookies()).set(UNLOCK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // No max-age: it goes when the browser does, and the database stops
    // honouring it after six idle minutes anyway.
  });
}

async function outcomeOf(reply: PinReply): Promise<PinOutcome> {
  if (reply.ok) {
    await keepToken(reply.token);
    return { unlocked: true };
  }
  if (reply.signed_out) return { unlocked: false, signedOut: true };
  return { unlocked: false, left: Math.max(0, reply.left ?? 0) };
}

/** The lock screen's PIN pad. */
export async function unlockApp(input: {
  pin: string;
}): Promise<ActionResult<PinOutcome>> {
  const parsed = parseInput(unlockSchema, input);
  // A malformed PIN is a wrong one, said the same way.
  if (!parsed.ok) return fail("That PIN is not right.", "pin");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("unlock_app", {
    p_pin: parsed.data.pin,
  });
  if (error) return failFromDb(error, "Could not check the PIN. Try again.");

  return ok(await outcomeOf(readReply(data)));
}

/**
 * Locks this browser now, for the idle timer and a new tab. Quiet on
 * failure: the screen is already covered, and the token expires by itself.
 */
export async function lockApp(): Promise<ActionResult> {
  const token = await unlockToken();
  if (!token) return ok();

  const supabase = await createClient();
  const { error } = await supabase.rpc("lock_app", { p_token: token });
  if (error) console.error("[app-lock] lock:", error.message);

  (await cookies()).delete(UNLOCK_COOKIE);
  return ok();
}

/**
 * Says this browser is still in use, once a minute while somebody is using
 * it, so the database's idle clock agrees with the screen's. Answers
 * whether it is still open.
 */
export async function touchAppLock(): Promise<ActionResult<{ open: boolean }>> {
  const supabase = await createClient();
  const token = await unlockToken();
  const { data, error } = await supabase.rpc(
    "app_lock_state",
    token ? { p_token: token } : {},
  );
  if (error) return failFromDb(error, "Could not reach Paisa.");

  const state = readLockState(data).state;
  return ok({ open: state === "open" || state === "off" });
}

/** A sign-in in the last ten minutes opens the app once, without the PIN. */
export async function claimFreshUnlock(): Promise<
  ActionResult<{ open: boolean }>
> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("claim_fresh_unlock");
  if (error) return failFromDb(error, "Could not reach Paisa.");

  await keepToken(data);
  return ok({ open: Boolean(data) });
}

/** Turns the lock on, or changes the PIN. */
export async function setAppPin(
  input: SetPinInput,
): Promise<ActionResult<PinOutcome>> {
  const parsed = parseInput(setPinSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_app_pin", {
    p_pin: parsed.data.pin,
    ...(parsed.data.current ? { p_current: parsed.data.current } : {}),
  });
  if (error) return failFromDb(error, "Could not save the PIN. Try again.");

  return ok(await outcomeOf(readReply(data)));
}

/** Turns the lock off. */
export async function removeAppPin(
  input: RemovePinInput,
): Promise<ActionResult<PinOutcome>> {
  const parsed = parseInput(removePinSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "remove_app_pin",
    parsed.data.current ? { p_current: parsed.data.current } : {},
  );
  if (error)
    return failFromDb(error, "Could not turn the lock off. Try again.");

  const reply = readReply(data);
  if (reply.ok) {
    (await cookies()).delete(UNLOCK_COOKIE);
    return ok({ unlocked: true });
  }
  return ok(await outcomeOf(reply));
}
