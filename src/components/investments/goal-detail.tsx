"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Pencil, Target, Trash2 } from "@/components/icons";

import { InvestmentList } from "@/components/investments/investment-list";
import { NewInvestmentButton } from "@/components/investments/new-investment-button";
import { useCurrency, useFormatMoney } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { EmptyNote, EmptyState } from "@/components/shared/empty-state";
import { DrawnCheck } from "@/components/shared/drawn-check";
import { HeroStat } from "@/components/shared/hero-stat";
import { ProgressBar } from "@/components/shared/progress-bar";
import { Section } from "@/components/shared/section";
import { ActionRow } from "@/components/shared/action-row";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { deleteGoal } from "@/actions/investments";
import { toast } from "@/lib/toast";
import { type GoalPlan, goalMonthLabel, goalPlan } from "@/lib/goal-plan";
import { cn } from "@/lib/utils";
import {
  type Investment,
  type InvestmentGoal,
  projectContributions,
} from "@/lib/investments";
import { lazySheet } from "@/components/shared/lazy-sheet";

const GoalSheet = lazySheet(() =>
  import("@/components/investments/goal-sheet").then((file) => file.GoalSheet),
);

/**
 * One goal: how much is in it, how far it is from its target, what keeps
 * adding to it, and the investments themselves. `goal` null is "No goal".
 */
export function GoalDetail({
  goal,
  investments,
  goals,
  today,
}: {
  goal: InvestmentGoal | null;
  /** Only this goal's investments, open and closed. */
  investments: Investment[];
  goals: InvestmentGoal[];
  today: string;
}) {
  const router = useRouter();
  const formatMoney = useFormatMoney();
  const currency = useCurrency();
  const [editing, setEditing] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  async function remove() {
    if (!goal) return;
    setDeleting(true);
    try {
      const result = await deleteGoal({ id: goal.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${goal.name} deleted`);
      setConfirming(false);
      router.push("/investments/goals");
    } catch (thrown) {
      console.error("[investments]", thrown);
      toast.error("Could not delete that. Check your connection.");
    } finally {
      setDeleting(false);
    }
  }

  const open = investments.filter((i) => i.status === "open");
  const closed = investments.filter((i) => i.status === "closed");
  const net = open.reduce((sum, i) => sum + i.net, 0);
  const target = goal?.targetAmount ?? null;
  const percent = target ? (net / target) * 100 : null;

  const monthly = open.reduce((sum, i) => {
    const s = i.schedule;
    if (!s || s.paused) return sum;
    if (s.cadence === "monthly") return sum + s.amount;
    if (s.cadence === "quarterly") return sum + s.amount / 3;
    return sum + s.amount / 12;
  }, 0);
  const inFiveYears = projectContributions(open, goal ? [goal] : [], today, 5);
  const plan =
    target && goal?.targetDate
      ? goalPlan({
          target,
          saved: net,
          monthly,
          today,
          targetDate: goal.targetDate,
          unit: 10 ** currency.decimals,
        })
      : null;

  const whole = (value: number) =>
    formatMoney(BigInt(Math.round(value)), { whole: true });

  return (
    <div className="space-y-2">
      <HeroStat
        label={goal ? "saved" : "not in any goal"}
        value={<Amount value={BigInt(net)} whole />}
        helper={
          monthly > 0
            ? `${whole(monthly)} a month going in`
            : `${open.length} open ${open.length === 1 ? "investment" : "investments"}`
        }
      >
        {target && percent !== null ? (
          <div className="mt-3 space-y-2">
            <ProgressBar
              percent={percent}
              label={`${Math.round(percent)}% of target`}
              tone="towards"
            />
            {percent >= 100 ? (
              <p className="text-income flex items-center gap-2 text-sm font-semibold">
                <DrawnCheck />
                Target of {whole(target)} reached
              </p>
            ) : (
              <p className="text-text-secondary text-sm">
                {`${Math.round(percent)}% of ${whole(target)}${
                  goal?.targetDate
                    ? ` by ${goalMonthLabel(goal.targetDate)}`
                    : ""
                }, ${whole(target - net)} to go`}
              </p>
            )}
            {plan ? <PlanLine plan={plan} whole={whole} /> : null}
          </div>
        ) : null}
        {monthly > 0 ? (
          <p className="text-text-secondary mt-2 text-sm">
            {whole(inFiveYears.total)} put in by {inFiveYears.until.slice(0, 4)}
          </p>
        ) : null}
      </HeroStat>

      {goal ? (
        <ActionRow
          label="This goal"
          actions={[
            {
              label: "Edit",
              icon: Pencil,
              onAction: () => setEditing(true),
            },
            {
              label: "Delete",
              icon: Trash2,
              tone: "destructive",
              onAction: () => setConfirming(true),
            },
          ]}
        />
      ) : null}

      {investments.length === 0 ? (
        <EmptyState
          icon={Target}
          title="Nothing in this goal yet"
          description="Add an investment here, or move one in with its Edit."
          action={
            <NewInvestmentButton
              goals={goals}
              today={today}
              goalId={goal?.id ?? null}
            />
          }
        />
      ) : (
        <>
          <Section
            title="Open"
            count={open.length}
            trailing={
              <NewInvestmentButton
                onHeading
                goals={goals}
                today={today}
                goalId={goal?.id ?? null}
              />
            }
          >
            {open.length > 0 ? (
              <InvestmentList investments={open} goals={goals} today={today} />
            ) : (
              <EmptyNote>Nothing open in this goal.</EmptyNote>
            )}
          </Section>

          {closed.length > 0 ? (
            <Section title="Closed" count={closed.length}>
              <InvestmentList
                investments={closed}
                goals={goals}
                today={today}
              />
            </Section>
          ) : null}
        </>
      )}

      {goal ? (
        <>
          <GoalSheet
            open={editing}
            onOpenChange={setEditing}
            goal={goal}
            goalCount={goals.length}
          />
          <ConfirmDialog
            open={confirming}
            onOpenChange={setConfirming}
            title={`Delete ${goal.name}?`}
            description="Its investments and their entries stay, under No goal."
            hold
            pending={deleting}
            onConfirm={() => void remove()}
          />
        </>
      ) : null}
    </div>
  );
}

/**
 * What the date asks of each month, and whether what goes in is enough:
 * "₹6,000 a month to reach it by Jun 2027 · on track", or behind by how
 * much and when it would be reached instead.
 */
function PlanLine({
  plan,
  whole,
}: {
  plan: GoalPlan;
  whole: (value: number) => string;
}) {
  if (plan.status === "reached") return null;
  if (plan.status === "overdue") {
    return (
      <p className="text-expense text-sm font-semibold">
        Past its date with {whole(plan.left)} still to go
      </p>
    );
  }
  return (
    <p className="text-sm">
      <span className="text-text-secondary">
        {whole(plan.needed)} a month needed.{" "}
      </span>
      <span
        className={cn(
          "font-semibold",
          plan.status === "on-track" ? "text-income" : "text-expense",
        )}
      >
        {plan.status === "on-track"
          ? "On track"
          : `Behind by ${whole(plan.shortBy)} a month`}
      </span>
      {plan.status === "behind" ? (
        <span className="text-text-secondary">
          {". "}
          {plan.reachedBy
            ? `At this rate, ${goalMonthLabel(plan.reachedBy)}`
            : plan.farOff
              ? "At this rate, more than 50 years away"
              : "Nothing going in yet"}
        </span>
      ) : null}
    </p>
  );
}
