import "server-only";

import { fromDb } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export type PersonBalance = {
  id: string;
  name: string;
  /** Minor units as text: what they owe you, below zero when you owe them. */
  owed: string;
  lastAt: string | null;
  dueOn: string | null;
  /** Minor units as text: how much is due on `dueOn`. */
  dueAmount: string | null;
};

export type DebtMovement = {
  id: string;
  kind: "lent" | "borrowed" | "got_back" | "paid_back";
  /** Minor units as text. */
  amount: string;
  accountName: string;
  occurredAt: string;
  dueOn: string | null;
  note: string | null;
};

/** Everyone the user has lent to or borrowed from, most recent first. */
export async function getPeople(): Promise<PersonBalance[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("people_balances")
    .select("person_id, name, owed, last_at, due_on, due_amount")
    .order("last_at", { ascending: false, nullsFirst: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.person_id!,
    name: row.name ?? "",
    owed: fromDb(row.owed ?? 0).toString(),
    lastAt: row.last_at,
    dueOn: row.due_on,
    dueAmount:
      row.due_amount === null ? null : fromDb(row.due_amount).toString(),
  }));
}

/** How many movements a person's sheet loads at a time. */
export const HISTORY_PAGE = 50;

/**
 * One person's movements, newest first, a page at a time: those after the
 * last one shown (`before`) when given. Loaded when their sheet opens, so the
 * screen never carries everybody's whole history.
 */
export async function getPersonHistory(
  personId: string,
  /** The last movement shown: the page continues after it. */
  before?: { at: string; id: string },
): Promise<{ movements: DebtMovement[]; hasMore: boolean }> {
  const supabase = await createClient();
  let query = supabase
    .from("debt_movements")
    .select(
      "id, kind, amount, occurred_at, due_on, note, account:accounts(name)",
    )
    .eq("person_id", personId)
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(HISTORY_PAGE + 1);
  // Both parts of the sort, so a run of movements at the same instant (a
  // back-dated day is stored at its midday) is not cut in two by a page.
  // Both values are checked by the schema: a datetime and a uuid.
  if (before) {
    query = query.or(
      `occurred_at.lt."${before.at}",and(occurred_at.eq."${before.at}",id.lt.${before.id})`,
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as {
    id: string;
    kind: DebtMovement["kind"];
    amount: number;
    occurred_at: string;
    due_on: string | null;
    note: string | null;
    account: { name: string } | null;
  }[];

  return {
    hasMore: rows.length > HISTORY_PAGE,
    movements: rows.slice(0, HISTORY_PAGE).map((row) => ({
      id: row.id,
      kind: row.kind,
      amount: fromDb(row.amount).toString(),
      accountName: row.account?.name ?? "Account",
      occurredAt: row.occurred_at,
      dueOn: row.due_on,
      note: row.note,
    })),
  };
}
