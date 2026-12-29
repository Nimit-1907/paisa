import "server-only";

import { cache } from "react";

import type { CurrencySettings } from "@/lib/money";
import { DEFAULT_CURRENCY_SETTINGS } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import {
  type VerifiedUser,
  getTokenUser,
  sessionIsActive,
} from "@/lib/supabase/verify";
import type { Database } from "@/types/database";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

/**
 * Who the token says this is, before its session is looked up. For asking
 * the next question at the same time as that one, never for an answer:
 * what is returned to a page waits for {@link getSessionUser}.
 */
export const getClaimedUser = cache(async (): Promise<VerifiedUser | null> => {
  return getTokenUser(await createClient());
});

/**
 * The signed-in user, from a session token verified locally (see
 * src/lib/supabase/verify.ts): no Auth round trip on a page render.
 * Writes check with Auth instead, through `requireUser()`.
 *
 * `cache()` keeps the layout, the page and anything below them to one check
 * per request instead of each running their own.
 */
export const getSessionUser = cache(async (): Promise<VerifiedUser | null> => {
  const claimed = await getClaimedUser();
  if (!claimed) return null;
  return (await sessionIsActive(await createClient())) ? claimed : null;
});

/** The signed-in user's profile row, or null. */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const claimed = await getClaimedUser();
  if (!claimed) return null;

  const supabase = await createClient();

  const [user, { data, error }] = await Promise.all([
    getSessionUser(),
    supabase.from("profiles").select("*").eq("id", claimed.id).maybeSingle(),
  ]);
  if (!user) return null;

  // A failed query must not read as "no profile": the layout would take that
  // for an un-onboarded user and send them back through setup, where they
  // would overwrite the name and currency they already chose.
  if (error) {
    throw new Error(`Could not load the profile: ${error.message}`);
  }

  return data;
});

/**
 * Currency settings for the current user, falling back to the app default so
 * a Server Component can format money before onboarding has run.
 */
export function currencyOf(profile: Profile | null): CurrencySettings {
  if (!profile) return DEFAULT_CURRENCY_SETTINGS;

  return {
    code: profile.currency_code,
    symbol: profile.currency_symbol,
    decimals: profile.decimal_places,
  };
}

/** Onboarding is "done" once the user has told us their name. */
export function needsOnboarding(profile: Profile | null): boolean {
  return profile === null || profile.display_name === null;
}
