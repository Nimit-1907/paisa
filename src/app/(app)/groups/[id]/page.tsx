import type { Metadata } from "next";

import { notFound } from "next/navigation";

import { GroupPage } from "@/components/groups/group-page";
import { PageShell } from "@/components/layout/page-shell";
import { localToday } from "@/lib/dates";
import { toCategoryOptions } from "@/lib/entry-options";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { getProfile } from "@/lib/profile";
import { getActiveAccounts } from "@/lib/queries/accounts";
import { getActiveCategories } from "@/lib/queries/categories";
import { getGroup } from "@/lib/queries/groups";

export const metadata: Metadata = { title: "Group" };

export default async function GroupDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [group, profile, accounts, categories] = await Promise.all([
    getGroup(id),
    getProfile(),
    getActiveAccounts().then((result) => result.rows),
    getActiveCategories("expense"),
  ]);
  if (!group) notFound();

  // Your own records are in your currency: a group in another one stays
  // out of them.
  const allowed =
    profile?.currency_code === group.currencyCode &&
    profile?.decimal_places === group.decimals;

  return (
    <PageShell>
      <GroupPage
        group={group}
        today={localToday(profile?.timezone ?? DEFAULT_TIME_ZONE)}
        posting={{
          allowed,
          accounts: accounts.map((account) => ({
            id: account.id,
            name: account.name,
          })),
          categories: toCategoryOptions(categories),
        }}
      />
    </PageShell>
  );
}
