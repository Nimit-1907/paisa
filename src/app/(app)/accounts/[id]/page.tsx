import type { Metadata } from "next";
import Link from "next/link";

import { notFound } from "next/navigation";

import { ArrowDownLeft, ArrowUpRight, Receipt } from "@/components/icons";

import { AccountActions } from "@/components/accounts/account-actions";
import { Amount } from "@/components/shared/amount";
import type { AccountView } from "@/components/accounts/types";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";
import { SectionHeader } from "@/components/shared/section-header";
import { ListCard } from "@/components/shared/surface";
import { AddRecordButton } from "@/components/records/add-record-button";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { cycleOf } from "@/lib/cycle";
import { localToday } from "@/lib/dates";
import { getProfile } from "@/lib/profile";
import {
  getAccount,
  getAccountBalance,
  getAccountMonthFlow,
  getAccountOtherMovements,
  getAccountTransactions,
  getAccountUsage,
  isUuid,
} from "@/lib/queries/accounts";
import { ACCOUNT_TYPE_LABELS } from "@/lib/schemas/accounts";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/shared/tile";
import { dateFormat } from "@/lib/date-format";

/** How many records the page lists before pointing at Records. */
const ACCOUNT_RECORDS_SHOWN = 50;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) return { title: "Account" };

  const account = await getAccount(id);
  return { title: account?.name ?? "Account" };
}

export default async function AccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // A malformed id is a 404, not a 500: the path is user-typed, and nothing
  // good comes of letting it reach a query.
  if (!isUuid(id)) notFound();

  const [account, profile] = await Promise.all([getAccount(id), getProfile()]);

  // RLS makes another user's account indistinguishable from one that does not
  // exist, which is exactly what we want to tell the browser.
  if (!account) notFound();

  // The month the user is in, as they count it: with a payday start, 5
  // January is still December's.
  const running = cycleOf(
    localToday(profile?.timezone ?? "Asia/Kolkata"),
    profile?.month_start_day ?? 1,
  );
  const monthStart = `${running.year}-${String(running.month).padStart(2, "0")}-01`;

  const [balance, flow, transactions, usageCount, others] = await Promise.all([
    getAccountBalance(id),
    getAccountMonthFlow(id, monthStart),
    getAccountTransactions(id, ACCOUNT_RECORDS_SHOWN),
    getAccountUsage(id),
    getAccountOtherMovements(id, profile?.timezone ?? "Asia/Kolkata"),
  ]);

  // The island below is a client component, so the account crosses the
  // boundary as the same `AccountView` every other screen uses, amounts as
  // minor-unit strings, because an RSC payload has no BigInt.
  const view: AccountView = {
    id: account.id,
    name: account.name,
    type: account.type,
    icon: account.icon,
    tint: account.tint,
    initialBalance: account.initial_balance.toString(),
    balance: balance.toString(),
    includeInTotal: account.include_in_total,
    creditLimit:
      account.credit_limit === null ? null : String(account.credit_limit),
    dueDay: account.due_day,
    archived: account.archived,
    usageCount,
  };

  const dateFormatter = dateFormat({
    day: "numeric",
    month: "short",
    timeZone: profile?.timezone ?? "Asia/Kolkata",
  });

  // Grouped by month, newest first, the way Records reads: fifty rows in
  // one undivided list gave no sense of when anything happened.
  const monthName = dateFormat({
    month: "long",
    year: "numeric",
    timeZone: profile?.timezone ?? "Asia/Kolkata",
  });
  const months: { label: string; rows: typeof transactions }[] = [];
  for (const transaction of transactions) {
    const label = monthName.format(new Date(transaction.occurredAt));
    const last = months[months.length - 1];
    if (last && last.label === label) last.rows.push(transaction);
    else months.push({ label, rows: [transaction] });
  }

  return (
    <PageShell>
      <PageHeader
        title={account.name}
        back={{ href: "/accounts", label: "Back to accounts" }}
        // "Cash account" rather than "Cash" under a title that may already
        // be "Cash".
        description={`${ACCOUNT_TYPE_LABELS[account.type]} account${
          account.archived ? " · Archived" : ""
        }`}
        actions={<AccountActions account={view} />}
      />

      <HeroStat
        label={
          <span className="flex min-w-0 items-center gap-2">
            <Tile tint={account.tint} icon={account.icon} size="sm" />
            <span className="truncate">Balance</span>
          </span>
        }
        value={
          <span className={balance < 0n ? "text-expense" : undefined}>
            <Amount value={balance} />
          </span>
        }
        split={
          <>
            <HeroSplit
              label="In this month"
              tint="bg-income-soft"
              icon={<ArrowDownLeft className="size-3.5" />}
              value={
                <span className="text-income">
                  <Amount value={flow.moneyIn} whole />
                </span>
              }
            />
            <HeroSplit
              label="Out this month"
              tint="bg-expense-soft"
              icon={<ArrowUpRight className="size-3.5" />}
              value={
                <span className="text-expense">
                  <Amount value={flow.moneyOut} whole />
                </span>
              }
            />
          </>
        }
      />

      {transactions.length === 0 ? (
        <>
          <SectionHeader className="mt-5 mb-1.5 px-1" title="Records" />
          <EmptyState
            icon={Receipt}
            title="Nothing here yet"
            description="Records booked against this account will show up here."
            action={<AddRecordButton />}
          />
        </>
      ) : (
        <>
          {months.map((group) => (
            <section
              key={group.label}
              aria-label={group.label}
              className="mt-5"
            >
              <SectionHeader
                className="mb-1.5 px-1"
                title={group.label}
                count={group.rows.length}
              />
              <ListCard>
                {group.rows.map((transaction) => (
                  <li
                    key={transaction.id}
                    className="flex min-h-14 items-center gap-3 px-3 py-2"
                  >
                    <Tile
                      tint={
                        transaction.type === "transfer"
                          ? "sky"
                          : transaction.categoryTint
                      }
                      icon={
                        transaction.type === "transfer"
                          ? "ArrowLeftRight"
                          : transaction.categoryIcon
                      }
                    />

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {transaction.note ??
                          transaction.categoryName ??
                          (transaction.type === "transfer"
                            ? "Transfer"
                            : "Record")}
                      </span>
                      <span className="text-text-secondary block truncate text-xs">
                        {dateFormatter.format(new Date(transaction.occurredAt))}
                        {transaction.counterparty
                          ? ` · ${transaction.signedAmount > 0n ? "from" : "to"} ${transaction.counterparty}`
                          : transaction.categoryName
                            ? ` · ${transaction.categoryName}`
                            : ""}
                      </span>
                    </span>

                    <span
                      className={cn(
                        "amount shrink-0 text-sm font-semibold",
                        transaction.signedAmount > 0n
                          ? "text-income"
                          : "text-text",
                      )}
                    >
                      <Amount
                        value={transaction.signedAmount}
                        signDisplay="always"
                      />
                    </span>
                  </li>
                ))}
              </ListCard>
            </section>
          ))}

          {transactions.length >= ACCOUNT_RECORDS_SHOWN ? (
            <p className="text-text-secondary mt-3 px-1 text-xs">
              The latest {ACCOUNT_RECORDS_SHOWN} records.{" "}
              <Link
                href={`/records?account=${account.id}`}
                className="text-text inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
              >
                See this account in Records
              </Link>
            </p>
          ) : null}
        </>
      )}
      {/* Lending and investing move this account's balance without being
          records: listed here so a balance never changes with nothing on
          its own screen to say why. */}
      {others.length > 0 ? (
        <section aria-label="Lending and investing" className="mt-6">
          <SectionHeader
            className="mb-1.5 px-1"
            title="Lending and investing"
            count={others.length}
          />
          <ListCard>
            {others.map((movement) => (
              <li key={movement.id}>
                <Link
                  href={movement.href}
                  className="hoverable:bg-surface-muted flex min-h-14 items-center gap-3 px-3 py-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {movement.label}
                    </span>
                    <span className="text-text-secondary block text-xs">
                      {dateFormatter.format(new Date(movement.at))}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "amount shrink-0 text-sm font-semibold",
                      movement.signedAmount > 0n ? "text-income" : "text-text",
                    )}
                  >
                    <Amount
                      value={movement.signedAmount}
                      signDisplay="always"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ListCard>
        </section>
      ) : null}
    </PageShell>
  );
}
