import "server-only";

import { type NoteMemory, onePerNote, usualNote } from "@/lib/note-memory";
import { localToInstant } from "@/lib/dates";
import { type LastAccounts, NO_LAST_ACCOUNTS } from "@/lib/entry-account";
import { fromDb } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * PostgREST's `.or()` takes a filter *string*, so an id that is not a uuid
 * could rewrite the filter rather than be matched by it. Ids reach these
 * functions straight from the URL, so they are checked before they are
 * spliced into one.
 */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

function assertUuid(value: string): string {
  if (!isUuid(value)) {
    throw new Error("Not a valid id");
  }
  return value;
}

type AccountRow = Database["public"]["Tables"]["accounts"]["Row"];

export type AccountWithBalance = AccountRow & {
  balance: bigint;
  /** Transactions and recurring rules pointing at this account. */
  usageCount: number;
};

/**
 * Every account with its balance and whether anything depends on it.
 *
 * Three cheap reads rather than one clever join: PostgREST cannot join a view
 * to a view, and merging by id here keeps each query trivially indexable.
 */
export async function getAccountsOverview(): Promise<AccountWithBalance[]> {
  const supabase = await createClient();

  const [accounts, balances, usage] = await Promise.all([
    supabase
      .from("accounts")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("account_balances").select("account_id, balance"),
    supabase
      .from("account_usage")
      .select("account_id, transaction_count, recurring_rule_count"),
  ]);

  if (accounts.error) throw new Error(accounts.error.message);
  if (balances.error) throw new Error(balances.error.message);
  if (usage.error) throw new Error(usage.error.message);

  const balanceById = new Map(
    balances.data.map((row) => [row.account_id, row.balance ?? 0]),
  );
  const usageById = new Map(
    usage.data.map((row) => [
      row.account_id,
      (row.transaction_count ?? 0) + (row.recurring_rule_count ?? 0),
    ]),
  );

  return accounts.data.map((account) => ({
    ...account,
    // fromDb, not BigInt(): PostgREST hands back a JS number for a bigint
    // column, and BigInt() throws on anything fractional or unsafe.
    balance: fromDb(balanceById.get(account.id) ?? account.initial_balance),
    usageCount: usageById.get(account.id) ?? 0,
  }));
}

/** One account, or null when it is not the caller's. */
export async function getAccount(id: string) {
  assertUuid(id);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("accounts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

/**
 * Records and repeating rules that point at one account.
 *
 * What decides whether Delete can remove it outright. The account screen
 * used to pass a hard-coded 0 here, which would have offered every account
 * as deletable and left the server to say no.
 */
export async function getAccountUsage(id: string): Promise<number> {
  assertUuid(id);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("account_usage")
    .select("transaction_count, recurring_rule_count")
    .eq("account_id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data?.transaction_count ?? 0) + (data?.recurring_rule_count ?? 0);
}

export async function getAccountBalance(id: string): Promise<bigint> {
  assertUuid(id);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("account_balances")
    .select("balance")
    .eq("account_id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return fromDb(data?.balance ?? 0);
}

export type AccountTransaction = {
  id: string;
  type: Database["public"]["Enums"]["transaction_type"];
  amount: bigint;
  note: string | null;
  occurredAt: string;
  /** Positive when the money came in, negative when it left. */
  signedAmount: bigint;
  counterparty: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  /** One of the eight Phase 14 tint keys. */
  categoryTint: string | null;
};

type TransactionJoinRow = {
  id: string;
  type: Database["public"]["Enums"]["transaction_type"];
  amount: number;
  note: string | null;
  occurred_at: string;
  account_id: string;
  to_account_id: string | null;
  category: {
    name: string;
    icon: string | null;
    tint: string | null;
  } | null;
  account: { name: string } | null;
  to_account: { name: string } | null;
};

/**
 * An account's records, newest first, both legs of a transfer included.
 *
 * The sign is worked out here rather than in the view: "did this account gain
 * or lose money" depends on which side of a transfer it is on.
 */
export async function getAccountTransactions(
  accountId: string,
  limit = 50,
): Promise<AccountTransaction[]> {
  assertUuid(accountId);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("transactions")
    .select(
      `id, type, amount, note, occurred_at, account_id, to_account_id,
       category:categories(name, icon, tint),
       account:accounts!transactions_account_id_fkey(name),
       to_account:accounts!transactions_to_account_id_fkey(name)`,
    )
    .or(`account_id.eq.${accountId},to_account_id.eq.${accountId}`)
    .order("occurred_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);

  return (data as unknown as TransactionJoinRow[]).map((row) => {
    const incoming =
      row.type === "income" ||
      (row.type === "transfer" && row.to_account_id === accountId);

    const amount = fromDb(row.amount);

    return {
      id: row.id,
      type: row.type,
      amount,
      note: row.note,
      occurredAt: row.occurred_at,
      signedAmount: incoming ? amount : -amount,
      counterparty:
        row.type === "transfer"
          ? row.to_account_id === accountId
            ? (row.account?.name ?? null)
            : (row.to_account?.name ?? null)
          : null,
      categoryName: row.category?.name ?? null,
      categoryIcon: row.category?.icon ?? null,
      categoryTint: (row.category?.tint as string | null) ?? null,
    };
  });
}

/**
 * Money in and out of one account during a month.
 *
 * Summed by the database: fetching the rows to add them up here would pull a
 * whole month of a busy account into memory on every render.
 */
export async function getAccountMonthFlow(
  accountId: string,
  month: string,
): Promise<{ moneyIn: bigint; moneyOut: bigint }> {
  assertUuid(accountId);
  const supabase = await createClient();

  const { data, error } = await supabase
    .rpc("account_month_flow", { p_account_id: accountId, p_month: month })
    .maybeSingle();

  if (error) throw new Error(error.message);

  return {
    moneyIn: fromDb(data?.money_in ?? 0),
    moneyOut: fromDb(data?.money_out ?? 0),
  };
}

/**
 * The accounts a picker may offer, archived ones excluded.
 *
 * An archived account keeps showing on the records that already reference it;
 * it just cannot be chosen for a new one.
 */
export async function getActiveAccounts() {
  const supabase = await createClient();

  // The balances come along because the transfer sheet warns when money is
  // being moved out of an account that has not got it. Two round trips in
  // parallel rather than one, which is still one request's worth of waiting,
  // and the view is the only thing that knows a *current* balance -
  // `accounts.initial_balance` is where it started.
  const [accounts, balances] = await Promise.all([
    supabase
      .from("accounts")
      .select("*")
      .eq("archived", false)
      .order("sort_order", { ascending: true }),
    supabase.from("account_balances").select("account_id, balance"),
  ]);

  if (accounts.error) throw new Error(accounts.error.message);

  /*
   * A failed balance lookup is reported, not thrown, and not dropped.
   *
   * Not thrown, because this runs in the signed-in layout and every screen
   * renders through it: taking Records, Budgets and Analysis down over a
   * figure that one advisory warning reads is the worse outcome. The
   * accounts themselves come from a separate query that *is* allowed to
   * fail the page.
   *
   * Not dropped either. `balancesKnown` travels with the rows so the
   * transfer sheet can tell "this account is fine" apart from "nobody
   * checked", and say the second out loud rather than staying quiet and
   * looking like the first.
   */
  if (balances.error) {
    console.error(
      "[accounts] account_balances lookup failed; transfer overdraw warnings cannot be checked:",
      balances.error.message,
    );
  }

  /*
   * Rows with no balance are left out rather than read as zero.
   *
   * Null from the view means "no answer", and an account recorded as
   * holding zero would make every transfer out of it look like an overdraw.
   * Leaving it out of the map is what gets it `balance: null` below, which
   * the sheet already reads as "nothing to check".
   */
  const balanceById = new Map(
    (balances.data ?? [])
      .filter((row) => row.balance !== null)
      .map((row) => [row.account_id, row.balance as number]),
  );

  const rows = (accounts.data ?? []).map((account) => {
    const current = balanceById.get(account.id);

    return {
      ...account,
      /*
       * Null when the view has nothing to say, never `initial_balance`.
       *
       * `initial_balance` is where the account started, which after a month
       * of records is not what it holds. Falling back to it would let the
       * transfer sheet warn about an overdraw that is not happening, or
       * stay quiet about one that is, and print the wrong figure as what
       * the account "has". Null is the only honest answer, and the sheet
       * already reads it as "nothing to check".
       */
      balance: current === undefined ? null : fromDb(current).toString(),
    };
  });

  return { rows, balancesKnown: !balances.error };
}

/** The four buckets `entry_defaults()` sorts the day into. */
export type PartOfDay = "morning" | "afternoon" | "evening" | "night";

const PARTS_OF_DAY: PartOfDay[] = ["morning", "afternoon", "evening", "night"];

export type EntryDefaults = {
  /** Where a new record of each type starts: see `guessAccounts`. */
  lastAccounts: LastAccounts;
  /** Categories usually picked at this time of day, most likely first. */
  suggestedCategoryIds: string[];
  /**
   * Which part of the day those categories were drawn from.
   *
   * Decided in the database, in the profile's timezone, so the label above
   * the row cannot disagree with the row, which is what reading the
   * device's own clock would do the moment somebody travelled.
   */
  partOfDay: PartOfDay;
};

/**
 * What the Add Record sheet can know before it is opened.
 *
 * Worked out from the records rather than remembered on the device: a
 * preference in localStorage is wrong the moment someone picks up their other
 * phone, and it is empty on the first one.
 */
export async function getEntryDefaults(): Promise<EntryDefaults> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("entry_defaults");

  // Never fatal: the sheet opens with its old defaults, which is a worse
  // guess rather than a broken screen.
  if (error) {
    console.error("[records]", error.message);
    return {
      lastAccounts: NO_LAST_ACCOUNTS,
      suggestedCategoryIds: [],
      partOfDay: "night",
    };
  }

  const value = (data ?? {}) as {
    lastAccounts?: Partial<Record<keyof LastAccounts, unknown>>;
    suggestedCategoryIds?: string[];
    partOfDay?: string;
  };

  const last = value.lastAccounts ?? {};
  const id = (raw: unknown) =>
    typeof raw === "string" && isUuid(raw) ? raw : null;

  const partOfDay = PARTS_OF_DAY.find((part) => part === value.partOfDay);

  return {
    lastAccounts: {
      expense: id(last.expense),
      income: id(last.income),
      transfer: id(last.transfer),
      transferTo: id(last.transferTo),
    },
    suggestedCategoryIds: (value.suggestedCategoryIds ?? []).filter(isUuid),
    partOfDay: partOfDay ?? "night",
  };
}

export type QuickAdd = {
  categoryId: string;
  name: string;
  icon: string | null;
  /** One of the eight Phase 14 tint keys. */
  tint: string | null;
  /** Minor units as text, an RSC payload cannot carry a BigInt. */
  amount: string;
  accountId: string;
  accountName: string;
  /** What it is usually called, "Chai", when it usually has one name. */
  note: string | null;
};

/**
 * The handful of things this person buys over and over.
 *
 * One tap fills the sheet instead of three. Worked out in the database from
 * the last sixty days, see `quick_adds()`, and never fatal: a sheet with
 * no chips is the sheet everybody had before.
 */
export async function getQuickAdds(): Promise<QuickAdd[]> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("quick_adds");

  if (error) {
    console.error("[records]", error.message);
    return [];
  }

  const quickAdds = (data ?? []).map((row) => ({
    categoryId: row.category_id,
    name: row.name,
    icon: row.icon,
    // The generator types a domain column as `unknown`.
    tint: (row.tint as string | null) ?? null,
    amount: fromDb(row.amount).toString(),
    accountId: row.account_id,
    accountName: row.account_name,
  }));
  if (quickAdds.length === 0) return [];

  // Their names, from the records they were worked out from. Without them
  // the chips say their category, as they always did.
  const { data: recent, error: notesError } = await supabase
    .from("transactions")
    .select("category_id, account_id, amount, note")
    .eq("type", "expense")
    .in("category_id", [...new Set(quickAdds.map((quick) => quick.categoryId))])
    .gte("occurred_at", new Date(Date.now() - 60 * 86_400_000).toISOString())
    .order("occurred_at", { ascending: false })
    .limit(300);
  if (notesError) console.error("[records]", notesError.message);

  return onePerNote(
    quickAdds.map((quick) => ({
      ...quick,
      note: usualNote(
        (recent ?? [])
          .filter(
            (row) =>
              row.category_id === quick.categoryId &&
              row.account_id === quick.accountId &&
              fromDb(row.amount).toString() === quick.amount,
          )
          .map((row) => row.note),
      ),
    })),
  );
}

/**
 * Notes this person has written before, most useful first, each with the
 * category it had last.
 *
 * Feeds the hints under the note, and the category a known note picks. A failure here costs a convenience
 * and nothing else, so it is logged and swallowed rather than taking the
 * whole sheet down with it, the same shape as `getQuickAdds`.
 */
export async function getNoteMemory(): Promise<NoteMemory[]> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("note_memory", {
    p_limit: 50,
  });

  if (error) {
    console.error("[records]", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    note: row.note,
    type: row.type,
    // Null for a transfer, which the generator cannot know.
    categoryId: row.category_id as string | null,
  }));
}

/** Payees used in the last year, most used first: Add Record's hints. */
export async function getPayeeSuggestions(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("payee_suggestions", {
    p_limit: 50,
  });
  if (error) {
    console.error("[records]", error.message);
    return [];
  }
  return (data ?? []).map((row) => row.payee);
}

/** Every tag this person has, by name: picked from in Add Record. */
export async function getTagNames(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tags")
    .select("name")
    .order("name")
    .limit(200);
  if (error) {
    console.error("[records]", error.message);
    return [];
  }
  return data.map((row) => row.name);
}

/** Money that moved through an account without a record: lending, investing. */
export type AccountOtherMovement = {
  id: string;
  label: string;
  /** Minor units, signed for the account: into it above zero. */
  signedAmount: bigint;
  /** An instant, for sorting and the date shown. */
  at: string;
  href: string;
};

/** How many of those an account's screen lists. */
export const ACCOUNT_OTHER_SHOWN = 20;

const DEBT_LABEL: Record<string, (name: string) => string> = {
  lent: (name) => `Lent to ${name}`,
  borrowed: (name) => `Borrowed from ${name}`,
  got_back: (name) => `${name} paid back`,
  paid_back: (name) => `Paid ${name} back`,
};

/**
 * The newest lending and investing movements through one account. They move
 * its balance but are not records, so without this the balance could change
 * with nothing on the account's own screen to say why.
 */
export async function getAccountOtherMovements(
  accountId: string,
  /** The user's zone: an entry is a day, placed at its local midday. */
  timeZone: string,
): Promise<AccountOtherMovement[]> {
  assertUuid(accountId);
  const supabase = await createClient();

  const [debts, entries] = await Promise.all([
    supabase
      .from("debt_movements")
      .select(
        "id, kind, amount, occurred_at, note, person_id, person:people(name)",
      )
      .eq("account_id", accountId)
      .order("occurred_at", { ascending: false })
      .limit(ACCOUNT_OTHER_SHOWN),
    supabase
      .from("investment_entries")
      .select(
        "id, type, amount, occurred_on, investment_id, investment:investments(name)",
      )
      .eq("account_id", accountId)
      .order("occurred_on", { ascending: false })
      .limit(ACCOUNT_OTHER_SHOWN),
  ]);

  if (debts.error) throw new Error(debts.error.message);
  if (entries.error) throw new Error(entries.error.message);

  const fromDebts = (
    debts.data as unknown as {
      id: string;
      kind: string;
      amount: number;
      occurred_at: string;
      note: string | null;
      person_id: string | null;
      person: { name: string } | null;
    }[]
  ).map((row) => {
    const amount = fromDb(row.amount);
    const into = row.kind === "borrowed" || row.kind === "got_back";
    // No person: a shared group's money, whose note says which bill.
    if (row.person_id === null) {
      return {
        id: row.id,
        label: row.note ?? (into ? "Paid back in a group" : "Lent in a group"),
        signedAmount: into ? amount : -amount,
        at: row.occurred_at,
        href: "/groups",
      };
    }
    return {
      id: row.id,
      label: (DEBT_LABEL[row.kind] ?? ((name: string) => name))(
        row.person?.name ?? "someone",
      ),
      signedAmount: into ? amount : -amount,
      at: row.occurred_at,
      href: "/lent-borrowed",
    };
  });

  const fromEntries = (
    entries.data as unknown as {
      id: string;
      type: string;
      amount: number;
      occurred_on: string;
      investment_id: string;
      investment: { name: string } | null;
    }[]
  ).map((row) => {
    const amount = fromDb(row.amount);
    const name = row.investment?.name ?? "an investment";
    return {
      id: row.id,
      label: row.type === "redeem" ? `Redeemed from ${name}` : `Into ${name}`,
      signedAmount: row.type === "redeem" ? amount : -amount,
      // An entry is a day: its local midday, as the database places it, so
      // it shows on its own date and sorts among the lending around it.
      at:
        localToInstant(`${row.occurred_on}T12:00`, timeZone)?.toISOString() ??
        `${row.occurred_on}T12:00:00Z`,
      href: `/investments/${row.investment_id}`,
    };
  });

  return [...fromDebts, ...fromEntries]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, ACCOUNT_OTHER_SHOWN);
}
