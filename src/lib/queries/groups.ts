import "server-only";

import { fromDb } from "@/lib/money";
import { getSessionUser } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

/*
 * Shared groups, read. RLS already limits every table to the groups the
 * user is a member of; these only shape the rows. Amounts leave as text
 * (minor units of the group's currency): the RSC payload has no BigInt.
 */

export type GroupSummary = {
  id: string;
  name: string;
  currencyCode: string;
  decimals: number;
  people: number;
  /** What the group owes you; below zero, what you owe it. */
  myNet: string;
};

export type GroupMember = {
  id: string;
  name: string;
  /** Uses Paisa (joined through the link), rather than a name only. */
  joined: boolean;
  isMe: boolean;
  net: string;
};

export type GroupBill = {
  id: string;
  note: string;
  amount: string;
  spentOn: string;
  paidBy: string;
  split: "equal" | "exact";
  shares: {
    memberId: string;
    amount: string;
    /** Its parts, when the bill was split by shares. */
    parts: number | null;
    /** Nobody typed it: a part of what the typed ones left. */
    filled: boolean;
  }[];
  /** You added it, so it can go in your own records. */
  mine: boolean;
  /** You may change or delete it. */
  canChange: boolean;
  /** Moves on with every edit, so a stale one is refused. */
  version: number;
  /** Who last edited it. */
  changedBy: string | null;
  /** Where it went in your own records, if you added it to them. */
  posted: { accountId: string; categoryId: string | null } | null;
  createdAt: string;
};

export type GroupSettlement = {
  id: string;
  fromMember: string;
  toMember: string;
  amount: string;
  settledOn: string;
  /** You may delete it. */
  canChange: boolean;
  createdAt: string;
};

export type GroupDetail = {
  id: string;
  name: string;
  currencyCode: string;
  decimals: number;
  inviteToken: string;
  /** You look after it: rename, renew the link, remove people, delete. */
  isOwner: boolean;
  myMemberId: string;
  members: GroupMember[];
  bills: GroupBill[];
  settlements: GroupSettlement[];
};

/** The groups you are in, the ones with money owed first. */
export async function getGroups(): Promise<GroupSummary[]> {
  const user = await getSessionUser();
  if (!user) return [];
  const supabase = await createClient();

  const [groups, balances] = await Promise.all([
    supabase
      .from("split_groups")
      .select("id, name, currency_code, decimal_places, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("split_balances").select("group_id, user_id, net"),
  ]);
  if (groups.error) throw new Error(groups.error.message);
  if (balances.error) throw new Error(balances.error.message);

  return groups.data
    .map((group) => {
      const rows = balances.data.filter((row) => row.group_id === group.id);
      const mine = rows.find((row) => row.user_id === user.id);
      return {
        id: group.id,
        name: group.name,
        currencyCode: group.currency_code,
        decimals: group.decimal_places,
        people: rows.length,
        myNet: fromDb(mine?.net ?? 0).toString(),
      };
    })
    .sort((a, b) => {
      const open = (g: GroupSummary) => (BigInt(g.myNet) === 0n ? 1 : 0);
      return open(a) - open(b);
    });
}

/** One group, everything on its screen. Null if it is not yours to see. */
export async function getGroup(id: string): Promise<GroupDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();

  const { data: group, error } = await supabase
    .from("split_groups")
    .select("id, user_id, name, currency_code, decimal_places, invite_token")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!group) return null;

  const [members, bills, settlements] = await Promise.all([
    supabase
      .from("split_balances")
      .select("member_id, user_id, name, net")
      .eq("group_id", id),
    supabase
      .from("split_bills")
      .select(
        "id, user_id, paid_by, amount, note, spent_on, split, created_at, expense_id, lent_id, version, changed_by, shares:split_shares(member_id, amount, parts, filled)",
      )
      .eq("group_id", id)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("split_settlements")
      .select(
        "id, user_id, from_member, to_member, amount, settled_on, created_at, expense_id, got_back_id",
      )
      .eq("group_id", id)
      .order("settled_on", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);
  if (members.error) throw new Error(members.error.message);
  if (bills.error) throw new Error(bills.error.message);
  if (settlements.error) throw new Error(settlements.error.message);

  const me = members.data.find((row) => row.user_id === user.id);
  if (!me?.member_id) return null;

  // The same rule as split_may_change, so a button is only drawn where it
  // works: yours, or one you are in or look after, unless whoever added it
  // is still here and has it in their own records.
  const isOwner = group.user_id === user.id;
  const here = new Set(members.data.map((row) => row.user_id));
  function canChange(
    addedBy: string | null,
    people: string[],
    posted: boolean,
  ) {
    if (addedBy === user!.id) return true;
    if (!isOwner && !people.includes(me!.member_id!)) return false;
    return !(posted && addedBy !== null && here.has(addedBy));
  }

  // Your own bills' postings, which only you can read: the account (and
  // category, for your share) an edit starts from.
  const mineBills = bills.data.filter((row) => row.user_id === user.id);
  const expenseIds = mineBills.flatMap((row) =>
    row.expense_id ? [row.expense_id] : [],
  );
  const lentIds = mineBills.flatMap((row) =>
    row.lent_id ? [row.lent_id] : [],
  );
  const [expenses, lent] = await Promise.all([
    expenseIds.length
      ? supabase
          .from("transactions")
          .select("id, account_id, category_id")
          .in("id", expenseIds)
      : Promise.resolve({ data: [], error: null }),
    lentIds.length
      ? supabase
          .from("debt_movements")
          .select("id, account_id")
          .in("id", lentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (expenses.error) throw new Error(expenses.error.message);
  if (lent.error) throw new Error(lent.error.message);
  const expenseOf = new Map((expenses.data ?? []).map((row) => [row.id, row]));
  const lentOf = new Map((lent.data ?? []).map((row) => [row.id, row]));

  function postedOf(row: {
    expense_id: string | null;
    lent_id: string | null;
  }) {
    const expense = row.expense_id ? expenseOf.get(row.expense_id) : undefined;
    if (expense?.account_id) {
      return { accountId: expense.account_id, categoryId: expense.category_id };
    }
    const moved = row.lent_id ? lentOf.get(row.lent_id) : undefined;
    return moved ? { accountId: moved.account_id, categoryId: null } : null;
  }

  return {
    id: group.id,
    name: group.name,
    currencyCode: group.currency_code,
    decimals: group.decimal_places,
    inviteToken: group.invite_token,
    isOwner,
    myMemberId: me.member_id,
    members: members.data
      .filter((row) => row.member_id && row.name)
      .map((row) => ({
        id: row.member_id!,
        name: row.name!,
        joined: row.user_id !== null,
        isMe: row.user_id === user.id,
        net: fromDb(row.net).toString(),
      }))
      // You first, then by name.
      .sort((a, b) =>
        a.isMe === b.isMe ? a.name.localeCompare(b.name) : a.isMe ? -1 : 1,
      ),
    bills: bills.data.map((row) => ({
      id: row.id,
      note: row.note,
      amount: fromDb(row.amount).toString(),
      spentOn: row.spent_on,
      paidBy: row.paid_by,
      split: row.split === "exact" ? "exact" : "equal",
      shares: (row.shares ?? []).map((share) => ({
        memberId: share.member_id,
        amount: fromDb(share.amount).toString(),
        parts: share.parts,
        filled: share.filled,
      })),
      mine: row.user_id === user.id,
      canChange: canChange(
        row.user_id,
        [row.paid_by],
        row.expense_id !== null || row.lent_id !== null,
      ),
      version: row.version,
      changedBy: row.changed_by,
      posted: row.user_id === user.id ? postedOf(row) : null,
      createdAt: row.created_at,
    })),
    settlements: settlements.data.map((row) => ({
      id: row.id,
      fromMember: row.from_member,
      toMember: row.to_member,
      amount: fromDb(row.amount).toString(),
      settledOn: row.settled_on,
      canChange: canChange(
        row.user_id,
        [row.from_member, row.to_member],
        row.expense_id !== null || row.got_back_id !== null,
      ),
      createdAt: row.created_at,
    })),
  };
}

export type GroupInvite = {
  groupId: string;
  name: string;
  alreadyMember: boolean;
  members: { id: string; name: string; open: boolean }[];
};

/** What an invite link shows. Null when the link does not work. */
export async function getGroupInvite(
  token: string,
): Promise<GroupInvite | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("split_invite", {
    p_token: token,
  });
  if (error) throw new Error(error.message);
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;

  const value = data as {
    group_id: string;
    name: string;
    member: boolean;
    members: { id: string; name: string; open: boolean }[];
  };
  return {
    groupId: value.group_id,
    name: value.name,
    alreadyMember: value.member,
    members: value.members ?? [],
  };
}

/**
 * What you are owed across groups in your own currency, less what you owe,
 * for net worth. Groups in another currency cannot be added to it.
 */
export async function getGroupsNet(currencyCode: string): Promise<bigint> {
  const groups = await getGroups();
  return groups
    .filter((group) => group.currencyCode === currencyCode)
    .reduce((sum, group) => sum + BigInt(group.myNet), 0n);
}
