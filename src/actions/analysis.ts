"use server";

import { z } from "zod";

import { type ActionResult, fail, ok, parseInput } from "@/lib/action-result";
import { requireUser } from "@/lib/auth-guard";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { getProfile } from "@/lib/profile";
import { bucketFor, MAX_RANGE_DAYS, periodLength } from "@/lib/period";
import {
  getCategorySeries,
  getPeriodList,
  type PeriodSpending,
} from "@/lib/queries/analysis";
import type { SeriesRow } from "@/lib/replay";
import { localToday } from "@/lib/recurring-check";
import { createClient } from "@/lib/supabase/server";

/** The weeks or years the period picker offers, with what went out in each. */
export async function loadPeriodList(input: {
  kind: "week" | "year";
}): Promise<ActionResult<PeriodSpending[]>> {
  const parsed = parseInput(
    z.object({ kind: z.enum(["week", "year"]) }),
    input,
  );
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  try {
    const profile = await getProfile();
    const timeZone = profile?.timezone ?? DEFAULT_TIME_ZONE;
    return ok(
      await getPeriodList(parsed.data.kind, localToday(timeZone), timeZone, {
        weekStart: profile?.week_start ?? 1,
        startDay: profile?.month_start_day ?? 1,
      }),
    );
  } catch (thrown) {
    console.error("[analysis]", thrown);
    return fail("Could not load that list.");
  }
}

const day = z.string().date();

/** What Replay plays: each category on each day, or month, of a period. */
export async function loadReplay(input: {
  from: string;
  to: string;
  kind: "expense" | "income";
}): Promise<ActionResult<SeriesRow[]>> {
  const parsed = parseInput(
    z
      .object({ from: day, to: day, kind: z.enum(["expense", "income"]) })
      .refine(({ from, to }) => {
        const days = periodLength({ kind: "custom", from, to });
        return days >= 1 && days <= MAX_RANGE_DAYS;
      }, "That is not a period."),
    input,
  );
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { from, to, kind } = parsed.data;
  try {
    return ok(
      await getCategorySeries(
        { from, to },
        bucketFor({ kind: "custom", from, to }),
        kind,
      ),
    );
  } catch (thrown) {
    console.error("[analysis]", thrown);
    return fail("Could not load the replay.");
  }
}
