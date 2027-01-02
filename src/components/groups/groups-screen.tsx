"use client";

import * as React from "react";

import { Plus, UsersGroup } from "@/components/icons";

import { size } from "@/components/groups/types";
import { CurrencyScope, useCurrency } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";
import { ListRow } from "@/components/shared/list-row";
import { HeadingButton } from "@/components/shared/heading-button";
import { Initials } from "@/components/shared/initials";
import { Section } from "@/components/shared/section";
import { ListCard } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import { groupCurrency } from "@/lib/group-currency";
import { groupsTotal } from "@/lib/split";
import type { GroupSummary } from "@/lib/queries/groups";
import { lazySheet } from "@/components/shared/lazy-sheet";

const NewGroupSheet = lazySheet(() =>
  import("@/components/groups/new-group-sheet").then(
    (file) => file.NewGroupSheet,
  ),
);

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
  const { code } = useCurrency();

  const { coming, owing, partial } = groupsTotal(groups, code);
  const total = coming - owing;
  // Groups in another currency are not in it, so it says which are.
  const where = partial ? `in ${code} groups` : "in all";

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
    <div className="space-y-2">
      {coming > 0n || owing > 0n ? (
        <HeroStat
          label={
            total > 0n
              ? `owed to you ${where}`
              : total < 0n
                ? `you owe ${where}`
                : `owed either way ${where}`
          }
          value={<Amount value={size(total)} />}
          tone={total > 0n ? "income" : total < 0n ? "expense" : "default"}
          split={
            coming > 0n && owing > 0n ? (
              <>
                <HeroSplit
                  label="To come in"
                  value={<Amount value={coming} />}
                />
                <HeroSplit label="To pay" value={<Amount value={owing} />} />
              </>
            ) : undefined
          }
        />
      ) : null}
      <Section
        title="Your groups"
        count={groups.length}
        trailing={
          <HeadingButton icon={Plus} onClick={() => setCreating(true)}>
            New group
          </HeadingButton>
        }
      >
        <ListCard>
          {groups.map((group) => {
            const net = BigInt(group.myNet);
            return (
              <li key={group.id}>
                <ListRow
                  href={`/groups/${group.id}`}
                  leading={<Initials name={group.name} />}
                  wrap
                  title={group.name}
                  subtitle={
                    group.toConfirm > 0
                      ? `${group.toConfirm} ${group.toConfirm === 1 ? "payment" : "payments"} to confirm`
                      : `${group.people} ${group.people === 1 ? "person" : "people"}, ${
                          net > 0n
                            ? "you are owed"
                            : net < 0n
                              ? "you owe"
                              : "settled"
                        }`
                  }
                  trailing={
                    net === 0n ? null : (
                      <CurrencyScope
                        currency={groupCurrency(
                          group.currencyCode,
                          group.decimals,
                        )}
                      >
                        <span
                          className={net > 0n ? "text-income" : "text-expense"}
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
      </Section>
    </div>
  );
}
