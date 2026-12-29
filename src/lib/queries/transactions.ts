import "server-only";

import { fromDb, toDb } from "@/lib/money";
import { prepareFilters } from "@/lib/prepare-filters";
import { cycleBounds, cycleOf } from "@/lib/cycle";
import { instantToLocal } from "@/lib/dates";
import { sumByDay } from "@/lib/day-bars";
import { recordsWindow } from "@/lib/records-window";
import type { TransactionFilters } from "@/lib/schemas/transactions";
import {
  type SearchReason,
  isSearchReason,
  searchAmount,
} from "@/lib/search-query";
import { type TintOf, getTintOf } from "@/lib/queries/categories";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type TransactionRow = {
  id: string;
  type: Database["public"]["Enums"]["transaction_type"];
  /** Always positive; the sign belongs to the type. Minor units as text. */
  amount: string;
  note: string | null;
  /** Who was paid, or who paid. */
  payee: string | null;
  /** Tag names, sorted. */
  tags: string[];
  occurredAt: string;
  accountId: string;
  accountName: string;
  toAccountId: string | null;
  toAccountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  /** One of the eight Phase 14 tint keys. */
  categoryTint: string | null;
  /** Set when a recurring rule created this row. */
  recurringRuleId: string | null;
  /**
   * How often that rule runs, so the detail can say "Repeats monthly"
   * rather than "Repeats".
   */
  recurringFrequency:
    Database["public"]["Enums"]["recurrence_frequency"] | null;
  /** "Worth it?" on a spend: true, false (a regret), or null, not said. */
  worthIt: boolean | null;
};

export type TransactionPage = {
  rows: TransactionRow[];
  hasMore: boolean;
  nextOffset: number;
};

export const PAGE_SIZE = 40;

/** A uuid no record carries: "these tags" with none existing matches nothing. */
const NO_TAG = "00000000-0000-4000-8000-000000000000";

/**
 * The ids of the tags named in a filter, or null when there is no tag
 * filter. Names that match no tag still filter: to nothing, rather than
 * the filter quietly falling away.
 */
async function resolveTagIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  names: string[] | undefined,
): Promise<string[] | null> {
  if (!names?.length) return null;
  const { data, error } = await supabase
    .from("tags")
    .select("id")
    .in("name", names);
  if (error) throw new Error(error.message);
  return data.length ? data.map((row) => row.id) : [NO_TAG];
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SELECT = `
  id, type, amount, note, payee, occurred_at, recurring_rule_id, worth_it,
  tag_links:transaction_tags(tag:tags(name)),
  account_id, to_account_id, category_id,
  category:categories(name, icon, tint),
  rule:recurring_rules(frequency),
  account:accounts!transactions_account_id_fkey(name),
  to_account:accounts!transactions_to_account_id_fkey(name)
`;

type JoinedRow = {
  id: string;
  type: Database["public"]["Enums"]["transaction_type"];
  amount: number;
  note: string | null;
  payee: string | null;
  tag_links: { tag: { name: string } | null }[] | null;
  occurred_at: string;
  recurring_rule_id: string | null;
  worth_it: boolean | null;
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
  rule: {
    frequency: Database["public"]["Enums"]["recurrence_frequency"];
  } | null;
};

function toRow(row: JoinedRow, tintOf: TintOf): TransactionRow {
  return {
    id: row.id,
    type: row.type,
    amount: fromDb(row.amount).toString(),
    note: row.note,
    payee: row.payee,
    tags: (row.tag_links ?? [])
      .map((link) => link.tag?.name)
      .filter((name): name is string => Boolean(name))
      .sort((a, b) => a.localeCompare(b)),
    occurredAt: row.occurred_at,
    accountId: row.account_id,
    accountName: row.account?.name ?? "Account",
    toAccountId: row.to_account_id,
    toAccountName: row.to_account?.name ?? null,
    categoryId: row.category_id,
    categoryName: row.category?.name ?? null,
    categoryIcon: row.category?.icon ?? null,
    categoryTint: tintOf(row.category_id, row.category?.tint),
    recurringRuleId: row.recurring_rule_id,
    recurringFrequency: row.rule?.frequency ?? null,
    worthIt: row.worth_it,
  };
}

type RecordsScope = {
  year: number;
  month: number;
  timeZone: string;
  decimals: number;
  filters?: TransactionFilters;
  /** The day a month starts on; 1 is the calendar month. */
  startDay?: number;
};

/**
 * The records on screen, before they are ordered and cut into pages: the
 * month or the range, with every filter applied. The list and the sums over
 * it both start here, so they cannot disagree about what matches.
 */
async function recordsQuery(
  columns: string,
  { year, month, timeZone, decimals, filters, startDay = 1 }: RecordsScope,
  count?: "exact",
) {
  const supabase = await createClient();
  const window = recordsWindow({
    year,
    month,
    timeZone,
    from: filters?.from,
    to: filters?.to,
    startDay,
  });

  let query = supabase
    .from("transactions")
    .select(
      filters?.tagNames?.length
        ? `${columns}, tag_filter:transaction_tags!inner(tag_id)`
        : columns,
      { count },
    );
  if (window.startsAt) query = query.gte("occurred_at", window.startsAt);
  if (window.endsAt) query = query.lt("occurred_at", window.endsAt);

  const prepared = prepareFilters(filters, decimals);

  if (prepared.notePattern) {
    // The pg_trgm GIN index on note is what keeps this fast.
    query = query.ilike("note", `%${prepared.notePattern}%`);
  }

  if (prepared.types) query = query.in("type", prepared.types);

  if (prepared.accountIds.length) {
    const ids = prepared.accountIds.join(",");
    // Either leg, an account's history includes transfers into it.
    query = query.or(`account_id.in.(${ids}),to_account_id.in.(${ids})`);
  }

  if (prepared.categoryIds) {
    query = query.in("category_id", prepared.categoryIds);
  }

  const tagIds = await resolveTagIds(supabase, filters?.tagNames);
  if (tagIds) {
    // An inner embed filters the rows without repeating them: an embed is
    // one JSON value per record, however many of its tags match.
    query = query.in("tag_filter.tag_id", tagIds);
  }

  if (prepared.worth !== null) query = query.eq("worth_it", prepared.worth);
  if (prepared.min !== null) query = query.gte("amount", toDb(prepared.min));
  if (prepared.max !== null) query = query.lte("amount", toDb(prepared.max));

  // The builder is a thenable: returned bare from an async function it
  // would be sent here, before the caller has ordered it.
  return { query };
}

/**
 * One page of records, newest first: the month on screen, or the range
 * the filters' dates set (see recordsWindow).
 *
 * Offset paging rather than a keyset cursor: a month is a bounded set, a few
 * hundred rows at most, and a cursor built from a timestamp would have to be
 * spliced into a PostgREST filter string, which is the shape that invites an
 * injection bug.
 *
 * One row more than the page is fetched; its presence is the answer to
 * "is there more to scroll?".
 */
export async function getMonthTransactions({
  year,
  month,
  timeZone,
  decimals,
  filters,
  startDay = 1,
  offset = 0,
  limit = PAGE_SIZE,
}: {
  year: number;
  month: number;
  timeZone: string;
  decimals: number;
  filters?: TransactionFilters;
  /** The day a month starts on; 1 is the calendar month. */
  startDay?: number;
  offset?: number;
  limit?: number;
}): Promise<TransactionPage> {
  const { query } = await recordsQuery(SELECT, {
    year,
    month,
    timeZone,
    decimals,
    filters,
    startDay,
  });

  const [{ data, error }, tintOf] = await Promise.all([
    query
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + limit),
    getTintOf(),
  ]);

  if (error) throw new Error(error.message);

  const rows = data as unknown as JoinedRow[];
  const hasMore = rows.length > limit;

  return {
    rows: rows.slice(0, limit).map((row) => toRow(row, tintOf)),
    hasMore,
    nextOffset: offset + limit,
  };
}

/** One spend, as the opened rows of "Where it went" show it. */
/** An account's newest records: its own, and transfers into it. */
export async function getAccountRecords(
  accountId: string,
  limit: number,
): Promise<TransactionRow[]> {
  if (!UUID.test(accountId)) throw new Error("Not an account id.");
  const supabase = await createClient();
  const [{ data, error }, tintOf] = await Promise.all([
    supabase
      .from("transactions")
      .select(SELECT)
      .or(`account_id.eq.${accountId},to_account_id.eq.${accountId}`)
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(limit),
    getTintOf(),
  ]);

  if (error) throw new Error(error.message);
  return (data as unknown as JoinedRow[]).map((row) => toRow(row, tintOf));
}

export type TopSpend = {
  id: string;
  /** Its note, or who was paid; null when it has neither. */
  name: string | null;
  on: string;
  amount: string;
};

/** The largest few spends of each category in a month, by category id. */
export async function getTopSpends({
  categoryIds,
  year,
  month,
  timeZone,
  startDay,
  each = 3,
}: {
  categoryIds: string[];
  year: number;
  month: number;
  timeZone: string;
  startDay: number;
  each?: number;
}): Promise<Record<string, TopSpend[]>> {
  const supabase = await createClient();
  const window = recordsWindow({ year, month, timeZone, startDay });

  const lists = await Promise.all(
    categoryIds.map(async (categoryId) => {
      let query = supabase
        .from("transactions")
        .select("id, amount, note, payee, occurred_at")
        .eq("type", "expense")
        .eq("category_id", categoryId);
      if (window.startsAt) query = query.gte("occurred_at", window.startsAt);
      if (window.endsAt) query = query.lt("occurred_at", window.endsAt);
      const { data, error } = await query
        .order("amount", { ascending: false })
        .order("id")
        .limit(each);
      if (error) throw new Error(error.message);
      return [
        categoryId,
        data.map((row) => ({
          id: row.id,
          name: row.note ?? row.payee,
          on: instantToLocal(row.occurred_at, timeZone).slice(0, 10),
          amount: fromDb(row.amount).toString(),
        })),
      ] as const;
    }),
  );
  return Object.fromEntries(lists);
}

/** What each kind of record adds up to, minor units as text. */
export type KindSums = Record<TransactionRow["type"], string>;

export type RecordSums = {
  totals: KindSums;
  counts: Record<TransactionRow["type"], number>;
  /** The days with something on them, by local day. */
  days: Record<string, KindSums>;
};

/** What PostgREST returns at most in one answer (supabase/config.toml). */
const MOST_ROWS = 1000;

/**
 * The list added up, by kind and by day, over every match.
 *
 * The chosen kind is left out of the filters: Spent, Received and Transfers
 * are the buttons that choose it, so each has to go on saying its own figure
 * while another is on.
 *
 * Added up here rather than in the database because a day is the user's, and
 * three narrow columns of a month are a few kilobytes.
 */
export async function getRecordSums(scope: RecordsScope): Promise<RecordSums> {
  const read = async (from: number, count?: "exact") => {
    const { query } = await recordsQuery(
      "type, amount, occurred_at",
      { ...scope, filters: { ...scope.filters, types: undefined } },
      count,
    );
    const result = await query
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + MOST_ROWS - 1);
    if (result.error) throw new Error(result.error.message);
    return result;
  };

  const first = await read(0, "exact");
  const rest = await Promise.all(
    Array.from(
      { length: Math.ceil((first.count ?? 0) / MOST_ROWS) - 1 },
      (_, page) => read((page + 1) * MOST_ROWS),
    ),
  );

  const rows = [first, ...rest].flatMap(
    (page) =>
      page.data as unknown as Pick<
        JoinedRow,
        "type" | "amount" | "occurred_at"
      >[],
  );
  return sumByDay(
    rows.map((row) => ({
      type: row.type,
      amount: fromDb(row.amount),
      on: instantToLocal(row.occurred_at, scope.timeZone).slice(0, 10),
    })),
  );
}

/** The search's own count and totals, without its rows. */
export async function countMatches(
  term: string,
  decimals: number,
): Promise<{ count: number; income: bigint; expense: bigint }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("search_totals", searchTerms(term, decimals))
    .maybeSingle();
  if (error) throw new Error(error.message);
  return {
    count: data?.match_count ?? 0,
    income: fromDb(data?.income ?? 0),
    expense: fromDb(data?.expense ?? 0),
  };
}

/** A typed term as the search functions take it. */
function searchTerms(term: string, decimals: number) {
  const trimmed = term.trim();
  const minor = searchAmount(trimmed, decimals);
  return {
    // Escape the wildcards a user can type, so they search literally.
    p_pattern: trimmed.replace(/[%_\\]/g, (match) => `\\${match}`),
    p_amount: minor === null ? undefined : toDb(minor),
  };
}

/** How many results one search returns before it asks for a narrower term. */
export const SEARCH_LIMIT = 100;

export type SearchResult = {
  rows: TransactionRow[];
  /** What each row was found by, keyed by its id. */
  reasons: Record<string, SearchReason>;
  /** How many records match, which can be more than `rows.length`. */
  matchCount: number;
  /** True when the limit was hit and there is more behind it. */
  hasMore: boolean;
  /** Totals over **every** match, not only the rows that came back. */
  income: bigint;
  expense: bigint;
};

/**
 * Every record matching a search, newest first, across every month.
 *
 * A match is the exact amount (when the term is only a number), the note,
 * the category's name or either account's name, decided once in the
 * database by search_reason(), which the totals use too.
 *
 * Deliberately not month-scoped, unlike {@link getMonthTransactions}. The
 * month is how this app is *read*, the switcher, the card, the totals, but
 * it is not how anybody searches: "rent" within November alone is a question
 * with an obvious answer, and the one worth asking is when the rent went up.
 *
 * Capped rather than paged. A search that returns more than a hundred rows
 * is a search term that is not narrow enough, and saying so is more useful
 * than an infinite scroll through three years of groceries.
 */
export async function searchTransactions(
  term: string,
  decimals: number,
): Promise<SearchResult> {
  const trimmed = term.trim();
  if (!trimmed) {
    return {
      rows: [],
      reasons: {},
      matchCount: 0,
      hasMore: false,
      income: 0n,
      expense: 0n,
    };
  }

  const supabase = await createClient();

  const terms = searchTerms(trimmed, decimals);

  // The rows are capped; the totals are not. Summing the hundred rows that
  // came back and calling it the total is wrong by whatever is behind the
  // cap, and wrong in the direction that reassures.
  const [matches, totals, tintOf] = await Promise.all([
    supabase.rpc("search_matches", {
      ...terms,
      p_limit: SEARCH_LIMIT + 1,
    }),
    supabase.rpc("search_totals", terms).maybeSingle(),
    getTintOf(),
  ]);

  if (matches.error) throw new Error(matches.error.message);
  if (totals.error) throw new Error(totals.error.message);

  const hasMore = matches.data.length > SEARCH_LIMIT;
  const found = matches.data.slice(0, SEARCH_LIMIT);
  const reasons: Record<string, SearchReason> = {};
  for (const match of found) {
    if (isSearchReason(match.reason)) reasons[match.id] = match.reason;
  }

  let rows: TransactionRow[] = [];
  if (found.length) {
    const page = await supabase
      .from("transactions")
      .select(SELECT)
      .in(
        "id",
        found.map((match) => match.id),
      )
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false });

    if (page.error) throw new Error(page.error.message);
    rows = (page.data as unknown as JoinedRow[]).map((row) =>
      toRow(row, tintOf),
    );
  }

  return {
    rows,
    reasons,
    matchCount: totals.data?.match_count ?? rows.length,
    hasMore,
    // A transfer counts for neither: it moves money between the user's own
    // accounts, and counting it would make a search for "transfer" look
    // like income.
    income: fromDb(totals.data?.income ?? 0),
    expense: fromDb(totals.data?.expense ?? 0),
  };
}

/** Income, expense and net for a month, the summary strip. */
export async function getMonthSummary(
  year: number,
  month: number,
): Promise<{ income: bigint; expense: bigint; net: bigint }> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .rpc("month_summary", {
      p_month: `${year}-${String(month).padStart(2, "0")}-01`,
    })
    .maybeSingle();

  if (error) throw new Error(error.message);

  const income = fromDb(data?.total_income ?? 0);
  const expense = fromDb(data?.total_expense ?? 0);

  return { income, expense, net: income - expense };
}

/** One record, for the edit sheet. */
export async function getTransaction(
  id: string,
): Promise<TransactionRow | null> {
  if (!UUID.test(id)) return null;

  const supabase = await createClient();

  const [{ data, error }, tintOf] = await Promise.all([
    supabase.from("transactions").select(SELECT).eq("id", id).maybeSingle(),
    getTintOf(),
  ]);

  if (error) throw new Error(error.message);
  if (!data) return null;

  return toRow(data as unknown as JoinedRow, tintOf);
}

/**
 * What went out on each day of a month, including the days nothing did.
 *
 * Feeds the bars on Home. `period_series` generates a row per
 * bucket in the range, so a quiet Sunday comes back as a zero rather than as
 * a gap, which is what lets the card draw a calendar rather than a list of
 * the days that happened to have something on them.
 */
export async function getMonthDays(
  year: number,
  month: number,
  /** The day a month starts on; 1 is the calendar month. */
  startDay = 1,
): Promise<{ on: string; expense: string }[]> {
  const supabase = await createClient();

  const { startsOn: from, endsOn: to } = cycleBounds(year, month, startDay);

  const { data, error } = await supabase.rpc("period_series", {
    p_from: from,
    p_to: to,
    p_bucket: "day",
  });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    on: row.bucket_start,
    expense: fromDb(row.expense).toString(),
  }));
}

/** What went out in each named month of a year, minor units as text. */
export async function getYearSpending(
  year: number,
  startDay = 1,
): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("period_series", {
    p_from: cycleBounds(year, 1, startDay).startsOn,
    p_to: cycleBounds(year, 12, startDay).endsOn,
    p_bucket: "day",
  });
  if (error) throw new Error(error.message);

  const months = Array.from({ length: 12 }, () => 0n);
  for (const row of data ?? []) {
    months[cycleOf(row.bucket_start, startDay).month - 1]! += fromDb(
      row.expense,
    );
  }
  return months.map(String);
}

/**
 * How many records there are in all, and the span they cover.
 *
 * For the Export screen's summary: "1,284 records · Sept 2024 – Nov 2026".
 *
 * All three ride `transactions_user_occurred_idx (user_id, occurred_at desc)`
 * from the initial schema: the count is an index-only scan of this user's
 * slice, and each date is the first row off one end of it, a btree reads
 * in either direction, so the ascending one costs no sort.
 */
// rubric:allow PERF-MISSING-INDEX the index is in 20261114120000_initial_schema.sql
export async function getRecordsSpan(): Promise<{
  count: number;
  first: string | null;
  last: string | null;
}> {
  const supabase = await createClient();

  const [total, earliest, latest] = await Promise.all([
    supabase.from("transactions").select("id", { count: "exact", head: true }),
    supabase
      .from("transactions")
      .select("occurred_at")
      .order("occurred_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("transactions")
      .select("occurred_at")
      .order("occurred_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  // All three, not only the count: a failed head read would hand back a
  // null date, and "86 records · Nothing logged yet" is a sentence that
  // argues with itself. The page catches this and drops the summary line.
  if (total.error) throw new Error(total.error.message);
  if (earliest.error) throw new Error(earliest.error.message);
  if (latest.error) throw new Error(latest.error.message);

  return {
    count: total.count ?? 0,
    first: earliest.data?.occurred_at ?? null,
    last: latest.data?.occurred_at ?? null,
  };
}

/**
 * What recurring rules posted as spending, by the local day it landed on.
 *
 * The month ribbon sets these apart from everyday spending. Read straight
 * from the records: a rule's own schedule says what should have happened,
 * and an edited or deleted record is what did.
 */
export async function getMonthBills({
  year,
  month,
  timeZone,
  startDay,
}: {
  year: number;
  month: number;
  timeZone: string;
  startDay: number;
}): Promise<{ on: string; amount: string }[]> {
  const supabase = await createClient();
  const window = recordsWindow({ year, month, timeZone, startDay });

  let query = supabase
    .from("transactions")
    .select("amount, occurred_at")
    .eq("type", "expense")
    .not("recurring_rule_id", "is", null);
  if (window.startsAt) query = query.gte("occurred_at", window.startsAt);
  if (window.endsAt) query = query.lt("occurred_at", window.endsAt);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return data.map((row) => ({
    on: instantToLocal(row.occurred_at, timeZone).slice(0, 10),
    amount: fromDb(row.amount).toString(),
  }));
}
