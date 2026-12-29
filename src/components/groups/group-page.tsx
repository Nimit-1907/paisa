"use client";

import * as React from "react";

import { Plus } from "@/components/icons";

import { GroupScreen } from "@/components/groups/group-screen";
import type { Posting } from "@/components/groups/types";
import { PageHeader } from "@/components/layout/page-header";
import { CurrencyScope } from "@/components/profile-provider";
import { Button } from "@/components/ui/button";
import { groupCurrency } from "@/lib/group-currency";
import type { GroupDetail } from "@/lib/queries/groups";

/**
 * The group's header and screen together, so the header's Add bill can open
 * the screen's sheet. Everything inside reads the group's currency.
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
  const [adding, setAdding] = React.useState(false);
  const people = group.members.length;

  return (
    <CurrencyScope currency={groupCurrency(group.currencyCode, group.decimals)}>
      <PageHeader
        back={{ href: "/groups", label: "Groups" }}
        title={group.name}
        // The currency only when it is not yours: then it explains why
        // nothing here goes in your records.
        description={`${people} ${people === 1 ? "person" : "people"}${
          posting.allowed ? "" : ` · in ${group.currencyCode}`
        }`}
        actions={
          <Button size="touch" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Add bill
          </Button>
        }
      />
      <GroupScreen
        group={group}
        today={today}
        posting={posting}
        addOpen={adding}
        onAddOpenChange={setAdding}
      />
    </CurrencyScope>
  );
}
