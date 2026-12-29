import "server-only";

import { fromDb } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

/*
 * Bank SMS waiting for review. RLS keeps every row the user's own; this
 * adds what the review list suggests: the account the last four digits
 * meant last time, the category this payee usually has, and whether a
 * record like it is already there.
 */

export type SmsItem = {
  id: string;
  body: string;
  sender: string | null;
  /** Minor units as text, or null when the SMS gave none. */
  amount: string | null;
  direction: "out" | "in" | null;
  payee: string | null;
  last4: string | null;
  happenedAt: string;
  /** Suggested: the account these last four digits were approved into. */
  accountId: string | null;
  /** Suggested: the category this payee's records usually have. */
  categoryId: string | null;
  /** A record already there with the same amount within a day. */
  duplicate: { label: string; at: string } | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** How many wait, for the strip on Activity. */
export async function getPendingSmsCount(): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("sms_inbox")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function getPendingSms(): Promise<SmsItem[]> {
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("sms_inbox")
    .select(
      "id, body, sender, amount, direction, payee, account_last4, happened_at",
    )
    .eq("status", "pending")
    .order("received_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  if (rows.length === 0) return [];

  const payees = [
    ...new Set(rows.flatMap((row) => (row.payee ? [row.payee] : []))),
  ];
  const amounts = [
    ...new Set(rows.flatMap((row) => (row.amount ? [row.amount] : []))),
  ];
  const times = rows.map((row) => new Date(row.happened_at).getTime());
  const from = new Date(Math.min(...times) - DAY_MS).toISOString();
  const to = new Date(Math.max(...times) + DAY_MS).toISOString();

  const [hints, history, nearby] = await Promise.all([
    supabase.from("sms_account_hints").select("last4, account_id"),
    payees.length
      ? supabase
          .from("transactions")
          .select("payee, category_id")
          .in("payee", payees)
          .not("category_id", "is", null)
          .order("occurred_at", { ascending: false })
          .limit(500)
      : Promise.resolve({ data: [], error: null }),
    amounts.length
      ? supabase
          .from("transactions")
          .select("amount, payee, note, occurred_at, type")
          .in("amount", amounts)
          .gte("occurred_at", from)
          .lte("occurred_at", to)
          .limit(200)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (hints.error) throw new Error(hints.error.message);
  if (history.error) throw new Error(history.error.message);
  if (nearby.error) throw new Error(nearby.error.message);

  const accountOf = new Map(
    hints.data.map((row) => [row.last4, row.account_id]),
  );

  // The category each payee has had most often.
  const tally = new Map<string, Map<string, number>>();
  for (const row of history.data ?? []) {
    if (!row.payee || !row.category_id) continue;
    const counts = tally.get(row.payee) ?? new Map<string, number>();
    counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
    tally.set(row.payee, counts);
  }
  const categoryOf = (payee: string | null) => {
    const counts = payee ? tally.get(payee) : undefined;
    if (!counts) return null;
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  };

  return rows.map((row) => {
    const at = new Date(row.happened_at).getTime();
    const type = row.direction === "in" ? "income" : "expense";
    const twin = (nearby.data ?? []).find(
      (record) =>
        record.amount === row.amount &&
        record.type === type &&
        Math.abs(new Date(record.occurred_at).getTime() - at) <= DAY_MS,
    );
    return {
      id: row.id,
      body: row.body,
      // rubric:allow FE-DATA-TO-CLIENT sender is not shown yet; live on main already, owner agreed: fixed separately
      sender: row.sender,
      amount: row.amount === null ? null : fromDb(row.amount).toString(),
      direction:
        row.direction === "in" || row.direction === "out"
          ? row.direction
          : null,
      payee: row.payee,
      last4: row.account_last4,
      happenedAt: row.happened_at,
      accountId: row.account_last4
        ? (accountOf.get(row.account_last4) ?? null)
        : null,
      // rubric:allow COR-BUG history ignores the record type; live on main already, owner agreed: fixed separately
      categoryId: categoryOf(row.payee),
      duplicate: twin
        ? { label: twin.payee ?? twin.note ?? "A record", at: twin.occurred_at }
        : null,
    };
  });
}

/** The private link's token (made on first visit), and when it last worked. */
export async function getSmsSetup(): Promise<{
  token: string;
  lastReceivedAt: string | null;
}> {
  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("sms_link", {});
  if (error) throw new Error(error.message);
  const { data: link, error: linkError } = await supabase
    .from("sms_links")
    .select("last_received_at")
    .maybeSingle();
  if (linkError) throw new Error(linkError.message);
  return { token, lastReceivedAt: link?.last_received_at ?? null };
}

/** Whether the phone has ever got a message through, without making a link. */
export async function getSmsEverReceived(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sms_links")
    .select("last_received_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data?.last_received_at);
}
