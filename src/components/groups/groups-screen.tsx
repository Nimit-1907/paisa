"use client";

import * as React from "react";

import { Plus, UsersGroup } from "@/components/icons";

import { NewGroupSheet } from "@/components/groups/new-group-sheet";
import { CurrencyScope } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { ListRow } from "@/components/shared/list-row";
import { SectionHeader } from "@/components/shared/section-header";
import { ListCard } from "@/components/shared/surface";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import { groupCurrency } from "@/lib/group-currency";
import type { GroupSummary } from "@/lib/queries/groups";

/**
 * Every group you are in, with where you stand in each: owed, owing or
 * settled. The figure is in the group's own currency.
 */
export function GroupsScreen({
  groups,
  myName,
}: {
  groups: GroupSummary[];
  myName: string;
}) {
  const [creating, setCreating] = React.useState(false);

  const sheet = (
    <NewGroupSheet open={creating} onOpenChange={setCreating} myName={myName} />
  );

  const newButton = (
    <Button size="touch" onClick={() => setCreating(true)}>
      <Plus className="size-4" aria-hidden="true" />
      New group
    </Button>
  );

  if (groups.length === 0) {
    return (
      <>
        <EmptyState
          icon={UsersGroup}
          title="No groups yet"
          description="Going to Goa with three friends? Make a group, add the bills as they come, and see who owes whom at the end."
          action={newButton}
        />
        {sheet}
      </>
    );
  }

  return (
    <div className="space-y-1.5">
      <SectionHeader
        className="min-h-11 items-center"
        title="Your groups"
        count={groups.length}
        trailing={
          <Button
            variant="ghost"
            size="touch"
            className="px-3"
            onClick={() => setCreating(true)}
          >
            <Plus className="size-4" aria-hidden="true" />
            New group
          </Button>
        }
      />
      <ListCard>
        {groups.map((group) => {
          const net = BigInt(group.myNet);
          return (
            <li key={group.id}>
              <ListRow
                href={`/groups/${group.id}`}
                leading={<Tile icon="HandCoins" size="md" />}
                title={group.name}
                subtitle={`${group.people} ${group.people === 1 ? "person" : "people"} · ${
                  net > 0n ? "You are owed" : net < 0n ? "You owe" : "Settled"
                }`}
                trailing={
                  net === 0n ? null : (
                    <CurrencyScope
                      currency={groupCurrency(
                        group.currencyCode,
                        group.decimals,
                      )}
                    >
                      <span
                        className={
                          net > 0n
                            ? "text-income text-sm font-semibold"
                            : "text-expense text-sm font-semibold"
                        }
                      >
                        <Amount value={net < 0n ? -net : net} />
                      </span>
                    </CurrencyScope>
                  )
                }
              />
            </li>
          );
        })}
      </ListCard>
      {sheet}
    </div>
  );
}
