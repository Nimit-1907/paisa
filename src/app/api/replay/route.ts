import { NextResponse } from "next/server";
import { z } from "zod";

import { LOCKED_RESPONSE, appLocked } from "@/lib/app-lock";
import { bucketFor, MAX_RANGE_DAYS, periodLength } from "@/lib/period";
import { getSessionUser } from "@/lib/profile";
import { getCategorySeries } from "@/lib/queries/analysis";

const day = z.string().date();
const query = z
  .object({ from: day, to: day, kind: z.enum(["expense", "income"]) })
  .refine(({ from, to }) => {
    const days = periodLength({ kind: "custom", from, to });
    return days >= 1 && days <= MAX_RANGE_DAYS;
  });

/**
 * What Replay plays: each category on each day, or month, of a period.
 *
 * A request of its own and not a server action: those wait in one line with
 * everything else the router is doing, with no limit on how long. See
 * lib/load-replay.ts.
 */
export async function GET(request: Request) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  if (await appLocked()) {
    return NextResponse.json(LOCKED_RESPONSE.body, LOCKED_RESPONSE.init);
  }

  const parsed = query.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "That is not a period." },
      { status: 400 },
    );
  }

  const { from, to, kind } = parsed.data;
  try {
    return NextResponse.json(
      await getCategorySeries(
        { from, to },
        bucketFor({ kind: "custom", from, to }),
        kind,
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (thrown) {
    console.error("[replay]", thrown);
    return NextResponse.json(
      { error: "Could not load the replay." },
      { status: 500 },
    );
  }
}
