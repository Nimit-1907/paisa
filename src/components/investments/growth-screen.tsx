"use client";

import * as React from "react";

import { TrendingUp } from "@/components/icons";

import { NewInvestmentButton } from "@/components/investments/new-investment-button";
import { useFormatMoney } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroStat } from "@/components/shared/hero-stat";
import { ListRow } from "@/components/shared/list-row";
import { Section } from "@/components/shared/section";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Card, ListCard } from "@/components/shared/surface";
import { Tile } from "@/components/shared/tile";
import {
  CADENCE_LABELS,
  type Horizon,
  HORIZONS,
  type Investment,
  type InvestmentGoal,
  KIND_META,
  projectContributions,
} from "@/lib/investments";
import { dateFormat } from "@/lib/date-format";

/**
 * Years from now, in money put in.
 *
 * Only what the running SIPs, RDs and other schedules will add on their own
 * dates, on top of what is in today. No return is assumed and no payout is
 * predicted, and the screen says so, because a figure that looks like a
 * forecast will be read as one.
 */
export function GrowthScreen({
  investments,
  goals,
  today,
}: {
  investments: Investment[];
  goals: InvestmentGoal[];
  today: string;
}) {
  const formatMoney = useFormatMoney();
  const [years, setYears] = React.useState<Horizon>(5);

  const projection = projectContributions(investments, goals, today, years);
  const until = formatMonthYear(projection.until);
  const whole = (value: number) => formatMoney(BigInt(value), { whole: true });

  if (investments.every((i) => i.status !== "open")) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="Nothing to grow yet"
        description="Add a SIP or RD and this shows what you will have put in, 1 to 20 years from now."
        action={<NewInvestmentButton goals={goals} today={today} />}
      />
    );
  }

  return (
    <div className="space-y-2">
      <HeroStat
        label={`put in by ${until}`}
        value={<Amount value={BigInt(projection.total)} whole />}
        helper={
          projection.added > 0
            ? `${whole(projection.added)} more than today's ${whole(projection.now)}`
            : `The same as today: nothing is set to repeat`
        }
      >
        <div className="mt-3 [&_button]:min-w-11">
          <SegmentedControl
            label="How far ahead"
            value={String(years) as `${Horizon}`}
            onChange={(next) => setYears(Number(next) as Horizon)}
            options={HORIZONS.map((value) => ({
              value: String(value) as `${Horizon}`,
              label: `${value}y`,
            }))}
          />
        </div>
      </HeroStat>

      <p className="text-text-secondary px-1 pt-1 text-sm">
        Counts what you have in today plus every instalment your schedules will
        post by then. No returns are assumed, and payouts are not predicted.
      </p>

      {projection.byGoal.length > 0 ? (
        <Section title="By goal">
          <ListCard>
            {projection.byGoal.map((row) => {
              const target = row.goal?.targetAmount ?? null;
              return (
                <li key={row.goal?.id ?? "none"}>
                  <ListRow
                    href={`/investments/goals/${row.goal?.id ?? "none"}`}
                    title={row.goal?.name ?? "No goal"}
                    wrap
                    wrapSubtitle
                    subtitle={[
                      row.added > 0
                        ? `+${whole(row.added)} from today`
                        : "No instalments",
                      target
                        ? row.total >= target
                          ? "target reached"
                          : `${Math.round((row.total / target) * 100)}% of target`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    trailing={<Amount value={BigInt(row.total)} whole />}
                  />
                </li>
              );
            })}
          </ListCard>
        </Section>
      ) : null}

      <Section
        title="What keeps adding"
        description={`Instalments from now to ${until}`}
      >
        {projection.contributors.length === 0 ? (
          <Card className="space-y-3 p-4 text-center">
            <p className="text-text-secondary text-sm">
              Nothing repeats, so nothing will be added on its own. A SIP or RD
              will show here.
            </p>
            <div className="flex justify-center">
              <NewInvestmentButton goals={goals} today={today} />
            </div>
          </Card>
        ) : (
          <ListCard>
            {projection.contributors.map((contributor) => {
              const { investment } = contributor;
              const meta = KIND_META[investment.kind];
              const schedule = investment.schedule;
              return (
                <li key={investment.id}>
                  <ListRow
                    wrap
                    href={`/investments/${investment.id}`}
                    leading={<Tile tint={meta.tint} icon={meta.icon} />}
                    title={investment.name}
                    subtitle={`${schedule ? `${whole(schedule.amount)} × ` : ""}${contributor.count}${
                      contributor.endsOn
                        ? `, ends ${formatMonthYear(contributor.endsOn)}`
                        : ""
                    }`}
                    trailing={
                      <>
                        +<Amount value={BigInt(contributor.added)} whole />
                      </>
                    }
                  />
                </li>
              );
            })}
          </ListCard>
        )}
      </Section>

      {projection.paused.length > 0 ? (
        <Section title="Paused" description="Not counted until you resume them">
          <ListCard>
            {projection.paused.map((investment) => (
              <li key={investment.id}>
                <ListRow
                  wrap
                  href={`/investments/${investment.id}`}
                  leading={
                    <Tile
                      tint={KIND_META[investment.kind].tint}
                      icon={KIND_META[investment.kind].icon}
                    />
                  }
                  title={investment.name}
                  subtitle={
                    investment.schedule
                      ? `${whole(investment.schedule.amount)} ${CADENCE_LABELS[
                          investment.schedule.cadence
                        ].toLowerCase()}`
                      : undefined
                  }
                />
              </li>
            ))}
          </ListCard>
        </Section>
      ) : null}
    </div>
  );
}

function formatMonthYear(day: string): string {
  return dateFormat({
    timeZone: "UTC",
    month: "short",
    year: "numeric",
  }).format(new Date(`${day}T00:00:00Z`));
}
