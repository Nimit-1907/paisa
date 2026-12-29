import type { Metadata } from "next";

import { HoldingsScreen } from "@/components/investments/holdings-screen";
import { InvestmentsTabs } from "@/components/investments/investments-tabs";
import { NewInvestmentButton } from "@/components/investments/new-investment-button";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { getInvestmentGoals, getInvestments } from "@/lib/queries/investments";
import { investmentsToday } from "@/lib/queries/investments-today";

export const metadata: Metadata = { title: "Holdings" };

export default async function HoldingsPage() {
  const [today, investments, goals] = await Promise.all([
    investmentsToday(),
    getInvestments(),
    getInvestmentGoals(),
  ]);

  return (
    <PageShell>
      <PageHeader
        title="Holdings"
        actions={
          investments.length > 0 ? (
            <NewInvestmentButton inHeader goals={goals} today={today} />
          ) : null
        }
      />
      <InvestmentsTabs />
      <HoldingsScreen investments={investments} goals={goals} today={today} />
    </PageShell>
  );
}
