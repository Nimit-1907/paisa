"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { copyLastMonthBudgets } from "@/actions/budgets";
import { BudgetList } from "@/components/budgets/budget-list";
import {
  type BudgetCategoryOption,
  BudgetSheet,
} from "@/components/budgets/budget-sheet";
import { MonthLimitSheet } from "@/components/budgets/month-limit-sheet";
import { LimitRow, MonthSummary } from "@/components/budgets/month-summary";
import { Copy, Plus, Target } from "@/components/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeader } from "@/components/shared/section-header";
import { Button } from "@/components/ui/button";
import { BackLayers } from "@/hooks/use-back-layer";
import type { MonthDays } from "@/lib/budget-days";
import type { BudgetOutlook } from "@/lib/budget-outlook";
import type {
  BudgetHint,
  BudgetLine,
  BudgetMonth,
} from "@/lib/queries/budgets";
import { toast } from "@/lib/toast";

/**
 * Budgets under its header: the month in one card, then every category's
 * budget with one day line down them.
 *
 * Spent comes from `month_summary`, so the numbers here are the numbers
 * Activity and Insights show.
 */
export function BudgetsScreen({
  month,
  monthLabel,
  data,
  categories,
  hints,
  isPastMonth,
  outlook,
  days,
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
  /** The running month only, both. */
  outlook: BudgetOutlook | null;
  days: MonthDays | null;
}) {
  const router = useRouter();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [limitOpen, setLimitOpen] = React.useState(false);
  const [copying, setCopying] = React.useState(false);
  // Kept while the sheet closes, so its title does not change on the way out.
  const [editing, setEditing] = React.useState<BudgetLine | null>(null);

  const budgeted = new Set(data.lines.map((line) => line.categoryId));
  const unbudgeted = categories.filter(({ id }) => !budgeted.has(id));

  function openSheet(line: BudgetLine | null) {
    setEditing(line);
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
    } catch (thrown) {
      console.error("[budgets]", thrown);
      toast.error("Could not copy them. Check your connection.");
    } finally {
      setCopying(false);
    }
  }

  const add = unbudgeted.length > 0 ? () => openSheet(null) : null;
  const empty = data.lines.length === 0 && !data.scope.limited;

  return (
    // The phone's Back closes a sheet, not the page.
    <BackLayers.Provider value={true}>
      {empty ? (
        <>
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
                <Button size="touch" onClick={() => openSheet(null)}>
                  <Plus className="size-4" aria-hidden="true" />
                  Set a budget
                </Button>
              )
            }
          />
          <div className="panel rounded-card divide-hairline divide-y px-4">
            {data.previousHasBudgets ? (
              <LimitRow icon={Plus} onClick={() => openSheet(null)}>
                Set a category budget instead
              </LimitRow>
            ) : null}
            <LimitRow onClick={() => setLimitOpen(true)}>
              Set a limit for the whole month
            </LimitRow>
          </div>
        </>
      ) : (
        <div className="pt-1.5 lg:grid lg:grid-cols-[5fr_7fr] lg:items-start lg:gap-4">
          <div className="lg:sticky lg:top-4">
            <MonthSummary
              data={data}
              outlook={outlook}
              isPastMonth={isPastMonth}
              onLimit={() => setLimitOpen(true)}
            />
          </div>
          <div className="mt-4 min-w-0 lg:mt-0">
            {data.lines.length > 0 ? (
              <BudgetList
                // Another month starts on its own today.
                key={month}
                lines={data.lines}
                days={days}
                onAdd={add}
                onOpen={openSheet}
              />
            ) : (
              <section aria-label="By category">
                <SectionHeader large title="By category" />
                <div className="panel rounded-card px-4">
                  <LimitRow icon={Plus} onClick={() => openSheet(null)}>
                    Set a budget to see where the limit goes
                  </LimitRow>
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      <BudgetSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        month={month}
        monthLabel={monthLabel}
        isPastMonth={isPastMonth}
        categories={unbudgeted}
        line={editing}
        hints={hints}
      />
      <MonthLimitSheet
        open={limitOpen}
        onOpenChange={setLimitOpen}
        month={month}
        monthLabel={monthLabel}
        current={data.monthLimit}
      />
    </BackLayers.Provider>
  );
}
