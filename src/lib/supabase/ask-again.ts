import type { Database } from "@/types/database";

/**
 * The database functions that only read: `stable` in their migrations, which
 * ask-again.test.ts checks. A function is always a POST, so nothing about the
 * request itself says whether asking twice is safe.
 *
 * Not here: `session_is_active`, which asks twice by itself (./verify.ts).
 */
export const READ_FUNCTIONS = [
  "account_month_flow",
  "backup_data",
  "balance_series",
  "budget_carry",
  "budget_hints",
  "budget_status",
  "category_series",
  "category_totals",
  "entry_defaults",
  "month_recurring_spent",
  "month_summary",
  "note_memory",
  "payee_suggestions",
  "period_series",
  "quick_adds",
  "recurring_candidates",
  "search_matches",
  "search_totals",
  "split_invite",
  "tag_totals",
] as const satisfies readonly (keyof Database["public"]["Functions"])[];

const READS = new Set<string>(READ_FUNCTIONS);
const REST = "/rest/v1/";
const RPC = `${REST}rpc/`;
const WAIT_MS = 150;

/** What is being read, or null for anything that might write. */
function readName(input: RequestInfo | URL, init?: RequestInit) {
  // A Request carries a body that can be read once. supabase-js sends none.
  if (input instanceof Request) return null;
  const { pathname } = new URL(input);
  const method = init?.method?.toUpperCase() ?? "GET";
  if (pathname.startsWith(RPC)) {
    const name = pathname.slice(RPC.length);
    return READS.has(name) ? name : null;
  }
  const reads = method === "GET" || method === "HEAD";
  return reads && pathname.startsWith(REST)
    ? pathname.slice(REST.length)
    : null;
}

/** The gateway could not reach the database. A 504 is a slow one: let it be. */
const dropped = (status: number) => status === 502 || status === 503;

/**
 * `fetch`, asking once more when a read got no answer.
 *
 * A screen asks several questions at once, so one connection dropped for a
 * moment would take the whole screen with it. Never for a write: the first
 * one may have been saved before the connection went.
 */
export const askAgain: typeof fetch = async (input, init) => {
  const name = readName(input, init);
  if (!name) return fetch(input, init);

  try {
    const answer = await fetch(input, init);
    if (!dropped(answer.status)) return answer;
    // Let go, not waited for: Next keeps a copy of a GET's answer, and with
    // that copy unread this never settles.
    answer.body?.cancel().catch(() => undefined);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
  }
  // Said out loud, or a fault that happens every time would only ever look
  // like a slow page. The name alone: an address can carry what was searched.
  console.warn("[read] no answer, asking again:", name);
  await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
  // Next answers a GET it has seen on this page from memory, the failed one
  // too. A signal is how to tell it to really ask.
  const signal = init?.signal ?? new AbortController().signal;
  return fetch(input, { ...init, signal });
};
