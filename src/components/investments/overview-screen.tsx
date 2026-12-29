"use client";

import { Layers, Target, TrendingUp } from "@/components/icons";

import { ComingUpList } from "@/components/investments/coming-up";
import { NewInvestmentButton } from "@/components/investments/new-investment-button";
import { useFormatMoney } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";
import { LinkRow } from "@/components/shared/link-row";
import { Section } from "@/components/shared/section";
import { ListCard } from "@/components/shared/surface";
import {
  comingUp,
  type Investment,
  type InvestmentGoal,
  openTotals,
  projectContributions,
} from "@/lib/investments";

/**
 * The first Investments screen: where the money stands and what happens
 * next. Everything else is a tap away on its own screen, so this one stays
 * short: the total, the next 30 days, and a line into each of the others.
 */
export function OverviewScreen({
  investments,
  goals,
  investedThisMonth,
  today,
}: {
  investments: Investment[];
  goals: InvestmentGoal[];
  investedThisMonth: number;
  today: string;
}) {
  const formatMoney = useFormatMoney();

  if (investments.length === 0) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="No investments yet"
        description="Add a SIP, FD, RD, stocks or anything else. Track what goes in and what comes out, by goal. Bank balances are not touched."
        action={<NewInvestmentButton goals={goals} today={today} />}
      />
    );
  }

  const totals = openTotals(investments);
  const upcoming = comingUp(investments, today);
  const fiveYears = projectContributions(investments, goals, today, 5);
  const closed = investments.length - totals.count;

  const whole = (value: number) => formatMoney(BigInt(value), { whole: true });

  return (
    <div className="space-y-2">
      <HeroStat
        label="Net invested"
        value={<Amount value={BigInt(totals.net)} whole />}
        helper={`${totals.count} open, ${whole(investedThisMonth)} in this month`}
        split={
          <>
            <HeroSplit
              label="Invested"
              value={<Amount value={BigInt(totals.invested)} whole />}
            />
            <HeroSplit
              label="Redeemed"
              value={<Amount value={BigInt(totals.redeemed)} whole />}
            />
          </>
        }
      />
      <Section
        title="Coming up"
        description="Next 30 days"
        trailing={<NewInvestmentButton onHeading goals={goals} today={today} />}
      >
        <ComingUpList items={upcoming} />
      </Section>

      <Section title="Explore">
        <ListCard>
          <li>
            <LinkRow
              href="/investments/holdings"
              icon={Layers}
              title="Holdings"
              detail={`${totals.count} open${closed > 0 ? `, ${closed} closed` : ""}, by kind`}
            />
          </li>
          <li>
            <LinkRow
              href="/investments/goals"
              icon={Target}
              title="Goals"
              detail={
                goals.length === 0
                  ? "Group investments by what they are for"
                  : `${goals.length} ${goals.length === 1 ? "goal" : "goals"}`
              }
            />
          </li>
          <li>
            <LinkRow
              href="/investments/growth"
              icon={TrendingUp}
              title="Growth"
              detail={
                fiveYears.added > 0
                  ? `${whole(fiveYears.total)} put in by ${yearOf(fiveYears.until)}`
                  : "What you will have put in, years from now"
              }
            />
          </li>
        </ListCard>
      </Section>
    </div>
  );
}

function yearOf(day: string): string {
  return day.slice(0, 4);
}
