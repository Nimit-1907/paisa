import type { Metadata } from "next";

import { AccountsScreen } from "@/components/accounts/accounts-screen";
import type { AccountView } from "@/components/accounts/types";
import { TransferButton } from "@/components/accounts/transfer-button";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { localToday } from "@/lib/dates";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { getProfile } from "@/lib/profile";
import { getAccountsOverview } from "@/lib/queries/accounts";
import { getInvestments } from "@/lib/queries/investments";
import { getGroupsNet } from "@/lib/queries/groups";
import { getPeople } from "@/lib/queries/people";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const [accounts, investments, profile, people, groupsNet] = await Promise.all(
    [
      getAccountsOverview(),
      getInvestments(),
      getProfile(),
      getPeople(),
      getProfile().then((loaded) =>
        getGroupsNet(loaded?.currency_code ?? "INR"),
      ),
    ],
  );
  // Owed to you, less what you owe: below zero when you owe more. Shared
  // groups count too: the part of a bill you paid for others left your
  // account as money lent, and is coming back.
  const lentNet =
    people.reduce((sum, person) => sum + BigInt(person.owed), 0n) + groupsNet;
  const today = localToday(profile?.timezone ?? DEFAULT_TIME_ZONE);

  // What open investments hold, at what went in less what came out: there
  // are no prices here, so this is cost, and the screen says so.
  const invested = investments
    .filter((investment) => investment.status === "open")
    // Floored at zero: one with more taken out than put in (a partial
    // redemption at a gain) still holds money, never a debt.
    .reduce((sum, investment) => {
      const net = BigInt(investment.net);
      return sum + (net > 0n ? net : 0n);
    }, 0n);

  // Amounts become strings on the way to the client: the RSC payload is JSON,
  // which has no BigInt, and a number would silently become a float.
  const view: AccountView[] = accounts.map((account) => ({
    id: account.id,
    name: account.name,
    type: account.type,
    icon: account.icon,
    tint: account.tint,
    initialBalance: String(account.initial_balance),
    balance: account.balance.toString(),
    includeInTotal: account.include_in_total,
    creditLimit:
      account.credit_limit === null ? null : String(account.credit_limit),
    dueDay: account.due_day,
    archived: account.archived,
    usageCount: account.usageCount,
  }));

  return (
    <PageShell width="wide">
      <PageHeader
        title="Accounts"
        description="Your balances"
        actions={
          <TransferButton
            accountCount={view.filter((account) => !account.archived).length}
          />
        }
      />
      <AccountsScreen
        accounts={view}
        invested={invested.toString()}
        lentNet={lentNet.toString()}
        today={today}
      />
    </PageShell>
  );
}
