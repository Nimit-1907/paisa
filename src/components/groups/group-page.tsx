"use client";

import { GroupScreen } from "@/components/groups/group-screen";
import type { Posting } from "@/components/groups/types";
import { PageHeader } from "@/components/layout/page-header";
import { CurrencyScope } from "@/components/profile-provider";
import { groupCurrency } from "@/lib/group-currency";
import type { GroupDetail } from "@/lib/queries/groups";

/**
 * The group's header and screen together. Everything inside reads the group's currency.
 */
export function GroupPage({
  group,
  today,
  posting,
}: {
  group: GroupDetail;
  today: string;
  posting: Posting;
}) {
  const people = group.members.length;

  return (
    <CurrencyScope currency={groupCurrency(group.currencyCode, group.decimals)}>
      <PageHeader
        back={{ href: "/groups", label: "Groups" }}
        title={group.name}
        // The currency only when it is not yours: then it explains why
        // nothing here goes in your records.
        description={`${people} ${people === 1 ? "person" : "people"}${
          posting.allowed ? "" : `, in ${group.currencyCode}`
        }`}
      />
      <GroupScreen group={group} today={today} posting={posting} />
    </CurrencyScope>
  );
}
