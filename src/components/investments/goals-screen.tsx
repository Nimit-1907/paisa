"use client";

import * as React from "react";

import Link from "next/link";

import { CARD } from "@/components/shared/surface";
import { Plus, Target } from "@/components/icons";

import { HeadingButton } from "@/components/shared/heading-button";
import { Section } from "@/components/shared/section";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { ProgressBar } from "@/components/shared/progress-bar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  type GoalTotal,
  goalTotals,
  type Investment,
  type InvestmentGoal,
} from "@/lib/investments";
import { goalMonthLabel } from "@/lib/goal-plan";
import { lazySheet } from "@/components/shared/lazy-sheet";

const GoalSheet = lazySheet(() =>
  import("@/components/investments/goal-sheet").then((file) => file.GoalSheet),
);

/**
 * What the money is for. One card per goal, each opening the goal's own
 * page; the progress bar is towards the target when there is one, or the
 * goal's share of everything when there is not.
 */
export function GoalsScreen({
  investments,
  goals,
}: {
  investments: Investment[];
  goals: InvestmentGoal[];
}) {
  const rows = goalTotals(goals, investments);

  if (goals.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="No goals yet"
        description="Retirement, a house, an emergency fund: give your investments a purpose, and set a target if you have one."
        action={<NewGoalButton goalCount={goals.length} />}
      />
    );
  }

  return (
    <Section
      title="Your goals"
      count={goals.length}
      trailing={<NewGoalButton onHeading goalCount={goals.length} />}
    >
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {rows.map((row) => (
          <li key={row.goal?.id ?? "none"}>
            <GoalCard row={row} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** "New goal", with its sheet. */
function NewGoalButton({
  goalCount,
  onHeading = false,
}: {
  goalCount: number;
  onHeading?: boolean;
}) {
  const [creating, setCreating] = React.useState(false);

  return (
    <>
      {onHeading ? (
        <HeadingButton icon={Plus} onClick={() => setCreating(true)}>
          New goal
        </HeadingButton>
      ) : (
        <Button size="touch" onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden="true" />
          New goal
        </Button>
      )}
      <GoalSheet
        open={creating}
        onOpenChange={setCreating}
        goal={null}
        goalCount={goalCount}
      />
    </>
  );
}

function GoalCard({ row }: { row: GoalTotal }) {
  // Investments with no goal are a bucket, not a goal: named as one and
  // drawn with a dashed edge, so the card does not read as a goal you set.
  const name = row.goal?.name ?? "No goal";
  const unassigned = row.goal === null;
  const percent = Math.round(row.percent);
  const target = row.goal?.targetAmount ?? null;

  return (
    <Link
      href={`/investments/goals/${row.goal?.id ?? "none"}`}
      className={cn(CARD, "pressable flex h-full flex-col px-4 py-3")}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="line-clamp-2 min-w-0 font-semibold break-words">
          {name}
        </span>
        <span className="text-text-secondary shrink-0 text-sm">
          {row.count} {row.count === 1 ? "investment" : "investments"}
        </span>
      </span>

      <span className="mt-2 text-2xl leading-none font-extrabold tracking-[-0.02em]">
        <Amount value={BigInt(row.net)} whole />
      </span>

      {/* A bar only against a target. A share of everything invested
          drawn the same way read as progress towards something. */}
      {row.basis === "target" && target ? (
        <ProgressBar
          className="mt-3"
          percent={row.percent}
          label={`${name}: ${percent}% of target`}
          tone="towards"
        />
      ) : null}
      <span className="text-text-secondary mt-2 text-sm">
        {row.basis === "target" && target ? (
          percent >= 100 ? (
            <>
              Target of <Amount value={BigInt(target)} whole /> reached
            </>
          ) : (
            <>
              {percent}% of <Amount value={BigInt(target)} whole />
              {row.goal?.targetDate
                ? ` by ${goalMonthLabel(row.goal.targetDate)}`
                : ""}
              , <Amount value={BigInt(Math.max(0, target - row.net))} whole />{" "}
              to go
            </>
          )
        ) : (
          `${percent}% of everything invested${unassigned ? "" : ", no target"}`
        )}
      </span>
    </Link>
  );
}
