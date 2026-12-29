import type { Metadata } from "next";

import { Store } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { ListRow } from "@/components/shared/list-row";
import { ListCard } from "@/components/shared/surface";
import { Tile } from "@/components/shared/tile";
import { localToInstant } from "@/lib/dates";
import { getMonthContext } from "@/lib/month-param";
import { getPayeeTotals } from "@/lib/queries/payees";
import { addDays } from "@/lib/recurrence";
import { localToday } from "@/lib/recurring-check";

export const metadata: Metadata = { title: "Payees" };

export default async function PayeesPage() {
  const { timeZone } = await getMonthContext(undefined);
  // Today and the 364 days before it: a year, whatever month it is.
  const from = addDays(localToday(timeZone), -364);
  const since = localToInstant(`${from}T00:00`, timeZone);
  const payees = since ? await getPayeeTotals(since.toISOString()) : [];

  return (
    <PageShell>
      <PageHeader title="Payees" description="Paid most this past year" />

      {payees.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No payees yet"
          description="Name who you paid when you add a record, and they add up here."
        />
      ) : (
        <ListCard>
          {payees.map((payee) => (
            <li key={payee.name}>
              <ListRow
                href={`/records?search=1&term=${encodeURIComponent(payee.name)}`}
                leading={
                  <Tile
                    tinted
                    tint={payee.categoryTint}
                    icon={payee.categoryIcon}
                  />
                }
                wrap
                title={payee.name}
                subtitle={[
                  `${payee.count} ${payee.count === 1 ? "time" : "times"}`,
                  payee.categoryName && payee.count > 1
                    ? `usually ${payee.categoryName}`
                    : payee.categoryName,
                ]
                  .filter(Boolean)
                  .join(", ")}
                trailing={<Amount value={BigInt(payee.total)} />}
              />
            </li>
          ))}
        </ListCard>
      )}
    </PageShell>
  );
}
