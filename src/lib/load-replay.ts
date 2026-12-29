import { z } from "zod";

import type { SeriesRow } from "@/lib/replay";

/** It answers in under a second; past this it is not coming. */
const WAIT_MS = 5_000;

const rows = z.array(
  z.object({ on: z.string(), categoryId: z.string(), total: z.string() }),
);

/**
 * Fetches what Replay plays. A request that hangs, as one can on a phone
 * coming back to a connection that has gone, is dropped and sent once more.
 * Throws when neither is answered, so the button never waits for good.
 */
export async function loadReplay(period: {
  from: string;
  to: string;
  kind: "expense" | "income";
}): Promise<SeriesRow[]> {
  const url = `/api/replay?${new URLSearchParams(period)}`;
  const ask = async () => {
    const answer = await fetch(url, { signal: AbortSignal.timeout(WAIT_MS) });
    if (!answer.ok) throw new Error(`Replay answered ${answer.status}`);
    return rows.parse(await answer.json());
  };
  return ask().catch(ask);
}
