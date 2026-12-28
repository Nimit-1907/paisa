import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { PeopleScreen } from "@/components/people/people-screen";
import { localToday } from "@/lib/dates";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { getProfile } from "@/lib/profile";
import { getActiveAccounts } from "@/lib/queries/accounts";
import { getPeople } from "@/lib/queries/people";

export const metadata: Metadata = { title: "Lent and borrowed" };

export default async function LentBorrowedPage() {
  const [people, accounts, profile] = await Promise.all([
    getPeople(),
    getActiveAccounts().then((result) => result.rows),
    getProfile(),
  ]);
  const timeZone = profile?.timezone ?? DEFAULT_TIME_ZONE;

  return (
    <PageShell>
      <PageHeader
        title="Lent and borrowed"
        description="Money between you and people"
      />
      <PeopleScreen
        people={people}
        accounts={accounts.map((account) => ({
          id: account.id,
          name: account.name,
        }))}
        today={localToday(timeZone)}
        timeZone={timeZone}
      />
    </PageShell>
  );
}
