import "server-only";

import { fromDb } from "@/lib/money";
import { nextOccurrence } from "@/lib/recurrence";
import { type RecurringRule, scheduleOf } from "@/lib/recurring-rule";
import { type SuggestedRule, suggestRule } from "@/lib/recurring-suggest";
import { type TintOf, getTintOf } from "@/lib/queries/categories";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export type { RecurringRule } from "@/lib/recurring-rule";

const SELECT = `
  id, type, amount, note, frequency, interval_count, start_date, anchor_day,
  end_date, next_run_on, last_run_on, skipped_dates, active,
  account_id, to_account_id, category_id,
  category:categories(name, icon, tint),
  account:accounts!recurring_rules_account_id_fkey(name),
  to_account:accounts!recurring_rules_to_account_id_fkey(name)
`;

type JoinedRule = {
  id: string;
  type: Database["public"]["Enums"]["transaction_type"];
  amount: number;
  note: string | null;
  frequency: Database["public"]["Enums"]["recurrence_frequency"];
  interval_count: number;
  start_date: string;
  anchor_day: number | null;
  end_date: string | null;
  next_run_on: string;
  last_run_on: string | null;
  skipped_dates: string[] | null;
  active: boolean;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  category: {
    name: string;
    icon: string | null;
    tint: string | null;
  } | null;
  account: { name: string } | null;
  to_account: { name: string } | null;
};

function toRule(
  row: JoinedRule,
  tintOf: TintOf,
  recordCount = 0,
): RecurringRule {
  const rule = {
    id: row.id,
    type: row.type,
    amount: fromDb(row.amount).toString(),
    note: row.note,
    accountId: row.account_id,
    accountName: row.account?.name ?? "Account",
    toAccountId: row.to_account_id,
    toAccountName: row.to_account?.name ?? null,
    categoryId: row.category_id,
    categoryName: row.category?.name ?? null,
    categoryIcon: row.category?.icon ?? null,
    categoryTint: tintOf(row.category_id, row.category?.tint),
    frequency: row.frequency,
    interval: row.interval_count,
    startDate: row.start_date,
    anchorDay: row.anchor_day,
    endDate: row.end_date,
    nextRunOn: row.next_run_on,
    lastRunOn: row.last_run_on,
    skippedDates: row.skipped_dates ?? [],
    active: row.active,
  };

  return {
    ...rule,
    // next_run_on is a cursor, which an edit can leave between two
    // occurrences; this is the date the user is actually told.
    dueOn: nextOccurrence(scheduleOf(rule), rule.nextRunOn),
    recordCount,
  };
}

/** Every rule the user has, soonest first, active before paused. */
export async function getRecurringRules(): Promise<RecurringRule[]> {
  const supabase = await createClient();

  const [rules, usage, tintOf] = await Promise.all([
    supabase
      .from("recurring_rules")
      .select(SELECT)
      .order("active", { ascending: false })
      .order("next_run_on", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("recurring_rule_usage").select("rule_id, transaction_count"),
    getTintOf(),
  ]);

  if (rules.error) throw new Error(rules.error.message);
  if (usage.error) throw new Error(usage.error.message);

  const counts = new Map(
    usage.data.map((row) => [row.rule_id, row.transaction_count ?? 0]),
  );

  return (rules.data as unknown as JoinedRule[]).map((row) =>
    toRule(row, tintOf, counts.get(row.id) ?? 0),
  );
}

/** One rule, or null when it is not the caller's. */
export async function getRecurringRule(
  id: string,
): Promise<RecurringRule | null> {
  if (!isUuid(id)) return null;

  const supabase = await createClient();

  const [rule, usage, tintOf] = await Promise.all([
    supabase.from("recurring_rules").select(SELECT).eq("id", id).maybeSingle(),
    supabase
      .from("recurring_rule_usage")
      .select("transaction_count")
      .eq("rule_id", id)
      .maybeSingle(),
    getTintOf(),
  ]);

  if (rule.error) throw new Error(rule.error.message);
  if (!rule.data) return null;

  return toRule(
    rule.data as unknown as JoinedRule,
    tintOf,
    usage.data?.transaction_count ?? 0,
  );
}

export type GeneratedRecord = {
  id: string;
  amount: string;
  note: string | null;
  occurredAt: string;
};

/** What a rule has created so far, newest first. */
export async function getRuleTransactions(
  ruleId: string,
  limit = 24,
): Promise<GeneratedRecord[]> {
  if (!isUuid(ruleId)) return [];

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("transactions")
    .select("id, amount, note, occurred_at")
    .eq("recurring_rule_id", ruleId)
    .order("occurred_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);

  return data.map((row) => ({
    id: row.id,
    amount: fromDb(row.amount).toString(),
    note: row.note,
    occurredAt: row.occurred_at,
  }));
}

/**
 * Records that look like they repeat, as rules worth offering. The
 * database groups alike records; suggestRule decides which keep a rhythm.
 */
export async function getRecurringSuggestions(
  today: string,
): Promise<SuggestedRule[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("recurring_candidates");
  if (error) {
    // rubric:allow COR-SWALLOW an offer on top of the screen, like note suggestions and the Tags card: the rules still show, and the error is logged
    console.error("[recurring]", error.message);
    return [];
  }
  return data
    .map((row) =>
      suggestRule(
        {
          key: row.key,
          type: row.type === "income" ? "income" : "expense",
          categoryId: row.category_id,
          accountId: row.account_id,
          label: row.label,
          dates: row.dates,
          amounts: row.amounts.map(fromDb),
        },
        today,
      ),
    )
    .filter((rule): rule is SuggestedRule => rule !== null)
    .slice(0, 10);
}
