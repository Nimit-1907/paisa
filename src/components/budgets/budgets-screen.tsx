"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import {
  Check,
  ChevronRight,
  Copy,
  Gauge,
  Plus,
  Target,
} from "@/components/icons";
import { toast } from "@/lib/toast";

import { copyLastMonthBudgets } from "@/actions/budgets";
import { MonthLimitSheet } from "@/components/budgets/month-limit-sheet";

import {
  type BudgetCategoryOption,
  type BudgetDraft,
  BudgetSheet,
} from "@/components/budgets/budget-sheet";
import { Pill } from "@/components/shared/pill";
import { ProgressBar } from "@/components/shared/progress-bar";
import { ListCard } from "@/components/shared/surface";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroStat } from "@/components/shared/hero-stat";
import { SectionHeader } from "@/components/shared/section-header";

import { Button } from "@/components/ui/button";
import { budgetLeftLabel } from "@/lib/budget-outlook";
import type { BudgetHint, BudgetMonth } from "@/lib/queries/budgets";
import { budgetPercent, budgetTone } from "@/lib/schemas/budgets";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/shared/tile";

/** Looking ahead in the running month; minor units as text. */
export type BudgetOutlook = {
  /** Recurring expenses still to come before the month ends. */
  billsDue: string;
  /** Safe to spend a day once those are set aside; null once over. */
  perDay: string | null;
  /** Where the month ends at this pace; null while too early to say. */
  projected: string | null;
};

/**
 * The Budgets tab.
 *
 * One month at a time, the same month the rest of the app is showing. Spent
 * comes from `month_summary`, so the numbers here are the numbers Records and
 * Analysis show, a budget screen that disagrees with the record list is
 * worse than no budget screen.
 */
export function BudgetsScreen({
  month,
  monthLabel,
  data,
  categories,
  hints,
  isPastMonth,
  outlook,
}: {
  /** `yyyy-mm`. */
  month: string;
  monthLabel: string;
  data: BudgetMonth;
  categories: BudgetCategoryOption[];
  /** What each category has cost, for the suggestions in the sheet. */
  hints: BudgetHint[];
  /** True only for a month that has ended, which is when it can be judged. */
  isPastMonth: boolean;
  /** The running month only. */
  outlook: BudgetOutlook | null;
}) {
  const router = useRouter();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [limitOpen, setLimitOpen] = React.useState(false);
  const [copying, setCopying] = React.useState(false);
  const [draft, setDraft] = React.useState<BudgetDraft | null>(null);

  /*
   * How the month finished, said once and quietly.
   *
   * Only for a month that has ended: while one is running "under budget" is
   * a guess, and in a month that has not started it is meaningless. No
   * celebration, no colour beyond the one the amounts already use, the
   * reward for keeping to a budget is the number, not applause.
   */
  const kept = data.lines.filter(
    (line) => BigInt(line.spent) <= BigInt(line.budget),
  ).length;

  // Decided once, in the query: everything against the month limit, or the
  // budgeted categories against their budgets.
  const limited = data.scope.limited;
  const totalBudget = BigInt(data.scope.budget);
  const totalSpent = BigInt(data.scope.spent);
  const remaining = totalBudget - totalSpent;
  const tone = budgetTone(totalSpent, totalBudget);
  const percent = budgetPercent(totalSpent, totalBudget);
  // Spending in categories with no budget, Rent say. The card compares
  // budgeted categories only, so it says how much it left out rather than
  // disagree with Records in silence.
  const unbudgeted = limited ? 0n : BigInt(data.monthExpense) - totalSpent;

  function openFor(categoryId: string, amount = "", rollover = false) {
    setDraft({ categoryId, amount, rollover });
    setSheetOpen(true);
  }

  function openNew() {
    setDraft(null);
    setSheetOpen(true);
  }

  async function copyLastMonth() {
    setCopying(true);
    try {
      const result = await copyLastMonthBudgets({ month });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { copied, limit } = result.data;
      if (copied === 0 && limit === false) {
        toast.error("Nothing to copy: last month's categories are archived.");
        return;
      }
      toast.success(
        copied > 0
          ? `Copied ${copied} ${copied === 1 ? "budget" : "budgets"} from last month`
          : limit
            ? "Copied last month's limit"
            : "Copied last month's budgets",
      );
      router.refresh();
    } catch {
      toast.error("Could not copy them. Check your connection.");
    } finally {
      setCopying(false);
    }
  }

  const limitSheet = (
    <MonthLimitSheet
      open={limitOpen}
      onOpenChange={setLimitOpen}
      month={month}
      monthLabel={monthLabel}
      current={data.monthLimit}
    />
  );

  const sheet = (
    <BudgetSheet
      open={sheetOpen}
      onOpenChange={setSheetOpen}
      month={month}
      monthLabel={monthLabel}
      categories={categories}
      draft={draft}
      hints={hints}
    />
  );

  if (data.lines.length === 0 && !limited) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={Target}
          title="No budgets this month"
          description={
            data.previousHasBudgets
              ? "Start from last month's limits and change what needs changing."
              : "Set a monthly limit per category and watch what is left, day by day."
          }
          action={
            data.previousHasBudgets ? (
              <Button
                size="touch"
                disabled={copying}
                onClick={() => void copyLastMonth()}
              >
                <Copy className="size-4" aria-hidden="true" />
                Copy last month&apos;s budgets
              </Button>
            ) : (
              <Button size="touch" onClick={openNew}>
                <Plus className="size-4" aria-hidden="true" />
                Set a budget
              </Button>
            )
          }
        />

        <div className="space-y-1">
          {data.previousHasBudgets ? (
            <QuietRow icon={Plus} onClick={openNew}>
              Set a category budget instead
            </QuietRow>
          ) : null}
          <QuietRow icon={Gauge} onClick={() => setLimitOpen(true)}>
            Set a limit for the whole month
          </QuietRow>
        </div>

        {sheet}
        {limitSheet}
      </div>
    );
  }

  return (
    // On a wide screen the month's figure stays on the left while the
    // categories run down the right, instead of one 900px column.
    <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-6 lg:space-y-0">
      <div className="space-y-6 lg:sticky lg:top-4">
        {/*
        The sentence someone opens this screen for is "how much a day have I
        got left", so it is the caption directly under the figure rather than
        the tail of a muted line. The ring keeps its job, the shape of the
        month at a glance, as the hero's aside, at a weight that does not
        argue with the number beside it.
      */}
        {/*
        One figure, one bar, one line. The hero used to carry a per-day
        sentence in small paise, a second "of budgeted" line and two
        buttons; the screen read as a dashboard. Adding a budget now lives
        on the list it adds to.
      */}
        <HeroStat
          label={remaining >= 0n ? budgetLeftLabel(limited) : "Over budget"}
          value={
            <span className={remaining >= 0n ? "text-text" : "text-expense"}>
              <Amount
                value={remaining < 0n ? -remaining : remaining}
                signDisplay="never"
                whole
              />
            </span>
          }
          trend={
            <Pill tone={tone === "over" ? "expense" : "quiet"}>
              {Math.round(percent)}% used
            </Pill>
          }
        >
          <ProgressBar
            percent={percent}
            pace={data.pace}
            label="Share of this month's budgets spent"
            className="mt-3"
          />

          <p className="text-text-secondary mt-2 text-sm">
            <Amount value={totalSpent} signDisplay="never" whole /> of{" "}
            <Amount value={totalBudget} signDisplay="never" whole /> spent
            {outlook?.perDay != null && data.daysLeft > 0 && remaining > 0n ? (
              <>
                {" · "}
                <Amount
                  value={BigInt(outlook.perDay)}
                  signDisplay="never"
                  whole
                />{" "}
                a day for {data.daysLeft} {data.daysLeft === 1 ? "day" : "days"}
                {BigInt(outlook.billsDue) > 0n ? (
                  <>
                    , after{" "}
                    <Amount
                      value={BigInt(outlook.billsDue)}
                      signDisplay="never"
                      whole
                    />{" "}
                    in bills still due
                  </>
                ) : null}
              </>
            ) : null}
          </p>

          {outlook ? (
            <PaceLine projected={outlook.projected} budget={totalBudget} />
          ) : null}

          {unbudgeted > 0n ? (
            <p className="text-text-secondary mt-1 text-sm">
              Budgeted categories only.{" "}
              <Amount value={unbudgeted} signDisplay="never" whole /> more went
              on ones without a budget.
            </p>
          ) : null}
        </HeroStat>

        <QuietRow icon={Gauge} onClick={() => setLimitOpen(true)}>
          {limited ? (
            <>
              Month limit{" "}
              <span className="font-semibold">
                <Amount value={totalBudget} signDisplay="never" whole />
              </span>
            </>
          ) : (
            "Set a limit for the whole month"
          )}
        </QuietRow>

        {isPastMonth && kept > 0 ? (
          <p className="text-income flex items-center gap-2 px-1 text-sm font-semibold">
            <Check className="size-4 shrink-0" aria-hidden="true" />
            You stayed under budget in {kept} of {data.lines.length}{" "}
            {data.lines.length === 1 ? "category" : "categories"}.
          </p>
        ) : null}
      </div>

      <section>
        <SectionHeader
          className="mb-1.5 min-h-11 items-center"
          title="By category"
          count={data.lines.length}
          trailing={
            <Button
              variant="ghost"
              size="touch"
              className="px-3"
              onClick={openNew}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add
            </Button>
          }
        />

        {data.lines.length === 0 ? (
          <p className="text-text-secondary px-1 text-sm">
            No category budgets this month. Add one to see where the limit goes.
          </p>
        ) : (
          <ListCard>
            {data.lines.map((line) => (
              <li key={line.categoryId}>
                <BudgetRow
                  line={line}
                  pace={data.pace}
                  onOpen={() =>
                    openFor(line.categoryId, line.base, line.rollover)
                  }
                />
              </li>
            ))}
          </ListCard>
        )}
      </section>

      {sheet}
      {limitSheet}
    </div>
  );
}

/** One quiet row that opens something: an icon, the words, a chevron. */
function QuietRow({
  icon: Icon,
  onClick,
  children,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-text hoverable:bg-surface-muted rounded-control -mx-1 flex min-h-11 w-full items-center gap-2 px-1 text-left text-sm"
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRight
        className="text-text-secondary size-4 shrink-0"
        aria-hidden
      />
    </button>
  );
}

/**
 * "At this pace: ₹41,900, over by ₹1,900", where the month ends if it goes
 * on as it has, or a plain "not enough data yet" in its first days.
 */
function PaceLine({
  projected,
  budget,
}: {
  projected: string | null;
  budget: bigint;
}) {
  if (projected === null) {
    return (
      <p className="text-text-secondary mt-1 text-sm">
        At this pace: not enough data yet
      </p>
    );
  }
  const end = BigInt(projected);
  const over = end - budget;
  return (
    <p className="text-text-secondary mt-1 text-sm">
      At this pace: <Amount value={end} signDisplay="never" whole />,{" "}
      {over > 0n ? (
        <span className="text-expense font-semibold">
          over by <Amount value={over} signDisplay="never" whole />
        </span>
      ) : (
        <>
          <Amount value={-over} signDisplay="never" whole /> to spare
        </>
      )}
    </p>
  );
}

function BudgetRow({
  line,
  pace,
  onOpen,
}: {
  line: BudgetMonth["lines"][number];
  pace: number | null;
  onOpen: () => void;
}) {
  const budget = BigInt(line.budget);
  const spent = BigInt(line.spent);
  const carry = BigInt(line.carry);
  // A budget rolled down to nothing by last month's overspend: anything
  // spent is over it. The shared helpers read a zero as "no budget".
  const emptied = budget === 0n && spent > 0n;
  const tone = emptied ? "over" : budgetTone(spent, budget);
  const over = spent - budget;
  const percent = emptied ? 100 : budgetPercent(spent, budget);
  const ahead =
    pace !== null && pace < 100 && tone !== "over" && percent > pace;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="hoverable:bg-surface-muted flex min-h-16 w-full items-center gap-3 py-3 text-left transition-colors"
    >
      <Tile tinted tint={line.tint} icon={line.icon} size="md" />

      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{line.name}</span>
          <span className="amount shrink-0 text-sm font-semibold tabular-nums">
            <Amount value={spent} signDisplay="never" whole />
            <span className="text-text-secondary font-normal">
              {" of "}
              <Amount value={budget} signDisplay="never" whole />
            </span>
          </span>
        </span>

        <ProgressBar
          percent={percent}
          pace={pace}
          label={`${line.name}: ${Math.round(percent)}% of the budget spent${
            ahead ? ", ahead of the month" : ""
          }`}
          className="mt-1.5 h-1.5"
        />

        <span
          className={cn(
            "mt-1 block text-sm",
            tone === "over"
              ? "text-expense font-semibold"
              : "text-text-secondary",
          )}
        >
          {tone === "over" ? (
            <>
              Over by <Amount value={over} signDisplay="never" whole />
            </>
          ) : (
            <>
              <Amount value={budget - spent} signDisplay="never" whole /> left
              {ahead ? " · ahead of the month" : null}
            </>
          )}
        </span>

        {carry !== 0n ? (
          <span className="text-text-secondary block text-sm">
            {carry > 0n ? "Includes " : "Less "}
            <Amount
              value={carry > 0n ? carry : -carry}
              signDisplay="never"
              whole
            />
            {carry > 0n ? " rolled over" : " carried over from overspending"}
          </span>
        ) : null}
      </span>
    </button>
  );
}
