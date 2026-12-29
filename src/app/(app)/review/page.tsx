import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { ReviewScreen } from "@/components/review/review-screen";
import { toCategoryOptions } from "@/lib/entry-options";
import { getActiveAccounts } from "@/lib/queries/accounts";
import { getActiveCategories } from "@/lib/queries/categories";
import { getPendingSms, getSmsEverReceived } from "@/lib/queries/sms";

export const metadata: Metadata = { title: "To review" };

export default async function ReviewPage() {
  const [items, accounts, categories, everReceived] = await Promise.all([
    getPendingSms(),
    getActiveAccounts().then((result) => result.rows),
    getActiveCategories(),
    getSmsEverReceived(),
  ]);

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/records", label: "Activity" }}
        title="To review"
        description="Read from your bank SMS"
      />
      <ReviewScreen
        items={items}
        accounts={accounts.map((account) => ({
          id: account.id,
          name: account.name,
        }))}
        categories={toCategoryOptions(categories)}
        everReceived={everReceived}
      />
    </PageShell>
  );
}
