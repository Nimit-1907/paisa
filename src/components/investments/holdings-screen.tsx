"use client";

import * as React from "react";

import { Layers } from "@/components/icons";

import { InvestmentList } from "@/components/investments/investment-list";
import { NewInvestmentButton } from "@/components/investments/new-investment-button";
import { Amount } from "@/components/shared/amount";
import { EmptyNote, EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/section";
import { SegmentedControl } from "@/components/shared/segmented-control";
import {
  INVESTMENT_KINDS,
  type Investment,
  type InvestmentGoal,
  KIND_META,
} from "@/lib/investments";

/**
 * Every investment, grouped by kind with what each kind holds, so "how much
 * is in FDs" is read off a heading rather than added up in your head.
 */
export function HoldingsScreen({
  investments,
  goals,
  today,
}: {
  investments: Investment[];
  goals: InvestmentGoal[];
  today: string;
}) {
  const [tab, setTab] = React.useState<"open" | "closed">("open");
  const closedCount = investments.filter((i) => i.status === "closed").length;
  const shown = investments.filter((i) => i.status === tab);

  if (investments.length === 0) {
    return (
      <EmptyState
        icon={Layers}
        title="Nothing held yet"
        description="Your SIPs, deposits, stocks and the rest will be listed here by kind."
        action={<NewInvestmentButton goals={goals} today={today} />}
      />
    );
  }

  const groups = INVESTMENT_KINDS.map((kind) => {
    const rows = shown.filter((investment) => investment.kind === kind);
    return {
      kind,
      rows,
      net: rows.reduce((sum, investment) => sum + investment.net, 0),
    };
  }).filter((group) => group.rows.length > 0);
  // A heading over every single row says less than the row does: only a
  // kind held more than once is a group.
  const several = groups.filter((group) => group.rows.length > 1);
  const single = groups
    .filter((group) => group.rows.length === 1)
    .flatMap((group) => group.rows);

  return (
    <div className="space-y-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <SegmentedControl
          label="Open or closed"
          value={tab}
          onChange={setTab}
          options={[
            { value: "open", label: "Open" },
            {
              value: "closed",
              label: closedCount > 0 ? `Closed ${closedCount}` : "Closed",
            },
          ]}
        />
        <NewInvestmentButton onHeading goals={goals} today={today} />
      </div>

      {groups.length === 0 ? (
        <EmptyNote>
          {tab === "open" ? "Nothing open right now." : "Nothing closed yet."}
        </EmptyNote>
      ) : (
        several.map((group) => (
          <Section
            key={group.kind}
            title={KIND_META[group.kind].long}
            count={group.rows.length}
            trailing={
              <span className="font-semibold">
                <Amount value={BigInt(group.net)} whole />
              </span>
            }
          >
            <InvestmentList
              investments={group.rows}
              goals={goals}
              today={today}
              showKind={false}
            />
          </Section>
        ))
      )}

      {single.length > 0 ? (
        <Section
          title={several.length > 0 ? "Everything else" : "All of them"}
          count={single.length}
        >
          <InvestmentList investments={single} goals={goals} today={today} />
        </Section>
      ) : null}
    </div>
  );
}
