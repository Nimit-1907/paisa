import type { Metadata } from "next";

import { notFound } from "next/navigation";

import { Receipt } from "@/components/icons";

import { AccountActions } from "@/components/accounts/account-actions";
import { Amount } from "@/components/shared/amount";
import type { AccountView } from "@/components/accounts/types";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";
import { AccountRecords } from "@/components/accounts/account-records";
import { LinkRow } from "@/components/shared/link-row";
import { ListRow } from "@/components/shared/list-row";
import { Section } from "@/components/shared/section";
import { getAccountRecords } from "@/lib/queries/transactions";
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
  getAccountUsage,
  isUuid,
} from "@/lib/queries/accounts";
import { ACCOUNT_TYPE_LABELS } from "@/lib/schemas/accounts";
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
    getAccountRecords(id, ACCOUNT_RECORDS_SHOWN),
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

  return (
    <PageShell>
      <PageHeader
        title={account.name}
        back={{ href: "/accounts", label: "Back to accounts" }}
        // "Cash account" rather than "Cash" under a title that may already
        // be "Cash".
        description={`${ACCOUNT_TYPE_LABELS[account.type]} account${
          account.archived ? ", archived" : ""
        }`}
        actions={<AccountActions account={view} />}
      />

      <div className="space-y-2">
        <HeroStat
          label={account.type === "loan" ? "Still owed" : "In this account"}
          value={<Amount value={balance} />}
          tone={balance < 0n ? "expense" : "default"}
          split={
            <>
              <HeroSplit
                label="In this month"
                value={
                  <span className="text-income">
                    <Amount value={flow.moneyIn} whole />
                  </span>
                }
              />
              <HeroSplit
                label="Out this month"
                value={<Amount value={flow.moneyOut} whole />}
              />
            </>
          }
        />

        {transactions.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Nothing here yet"
            description="Records booked against this account will show up here."
            action={<AddRecordButton />}
          />
        ) : (
          <AccountRecords accountId={account.id} rows={transactions} />
        )}

        {transactions.length >= ACCOUNT_RECORDS_SHOWN ? (
          <ListCard>
            <li>
              <LinkRow
                href={`/records?account=${account.id}`}
                icon={Receipt}
                title="See all in Activity"
                detail={`The latest ${ACCOUNT_RECORDS_SHOWN} are here`}
              />
            </li>
          </ListCard>
        ) : null}

        {/* Lending and investing move this account's balance without being
          records: listed here so a balance never changes with nothing on
          its own screen to say why. */}
        {others.length > 0 ? (
          <Section title="Lending and investing" count={others.length}>
            <ListCard>
              {others.map((movement) => (
                <li key={movement.id}>
                  <ListRow
                    href={movement.href}
                    title={movement.label}
                    subtitle={dateFormatter.format(new Date(movement.at))}
                    trailing={
                      <span
                        className={
                          movement.signedAmount > 0n ? "text-income" : undefined
                        }
                      >
                        <Amount
                          value={movement.signedAmount}
                          signDisplay="always"
                        />
                      </span>
                    }
                  />
                </li>
              ))}
            </ListCard>
          </Section>
        ) : null}
      </div>
    </PageShell>
  );
}
