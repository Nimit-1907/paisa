import { Card } from "@/components/shared/surface";
import { ChevronRight, Gauge } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { ProgressBar } from "@/components/shared/progress-bar";
import { RollingAmount } from "@/components/shared/rolling-amount";
import { type BudgetOutlook, budgetLeftLabel } from "@/lib/budget-outlook";
import type { BudgetMonth } from "@/lib/queries/budgets";
import { budgetPercent } from "@/lib/schemas/budgets";
import { cn } from "@/lib/utils";

/** The month in one card: what is left, a day's money and how it ends. */
export function MonthSummary({
  data,
  outlook,
  isPastMonth,
  onLimit,
}: {
  data: BudgetMonth;
  /** The running month only. */
  outlook: BudgetOutlook | null;
  isPastMonth: boolean;
  onLimit: () => void;
}) {
  // Decided once, in the query: everything against the month limit, or the
  // budgeted categories against their budgets.
  const { limited } = data.scope;
  const budget = BigInt(data.scope.budget);
  const spent = BigInt(data.scope.spent);
  const left = budget - spent;
  const over = left < 0n;
  const percent = budgetPercent(spent, budget);
  // Spending in categories with no budget, Rent say. The card compares
  // budgeted categories only, so it says how much it left out rather than
  // disagree with Activity in silence.
  const unbudgeted = limited ? 0n : BigInt(data.monthExpense) - spent;
  // Only once the month is over: until then "under budget" is a guess.
  const kept = data.lines.filter(
    (line) => BigInt(line.spent) <= BigInt(line.budget),
  ).length;

  const label = budgetLeftLabel(limited);
  const words = over
    ? "over budget"
    : isPastMonth
      ? "under budget"
      : label.charAt(0).toLowerCase() + label.slice(1);
  return (
    <Card as="section" aria-label={words} className="amount-lead px-4 pt-3">
      {/* On a wide screen the month so far, and beside it where it is going. */}
      <div className="lg:grid lg:grid-cols-2 lg:gap-10">
        <div>
          <p
            className={cn(
              "flex flex-wrap items-baseline gap-x-2 pb-3 leading-tight font-semibold",
              over && "text-expense",
            )}
          >
            <span className="text-[32px] leading-none font-extrabold tracking-[-0.03em]">
              <RollingAmount value={(over ? -left : left).toString()} />
            </span>
            {words}
          </p>

          <ProgressBar
            percent={percent}
            // Nearly used is a warning only while the month still runs.
            pace={isPastMonth ? 100 : null}
            label="Share of this month's budgets spent"
          />
          <p className="text-text-secondary flex justify-between gap-3 pt-2 pb-3 text-sm">
            <span>
              <Amount value={spent} signDisplay="never" whole /> of{" "}
              <Amount value={budget} signDisplay="never" whole /> spent
            </span>
            <span className="shrink-0">{Math.round(percent)}% used</span>
          </p>
        </div>
        <div>
          {outlook ? (
            <Ahead
              outlook={outlook}
              budget={budget}
              over={over}
              daysLeft={data.daysLeft}
            />
          ) : null}

          {isPastMonth && kept > 0 ? (
            <p className="text-text-secondary pb-3 text-sm font-semibold">
              {kept} of {data.lines.length}{" "}
              {data.lines.length === 1 ? "category" : "categories"} stayed under
            </p>
          ) : null}

          {unbudgeted > 0n ? (
            <p className="text-text-secondary pb-3 text-sm">
              Budgeted categories only.{" "}
              <Amount value={unbudgeted} signDisplay="never" whole /> more went
              on the rest.
            </p>
          ) : null}
        </div>
      </div>

      <LimitRow onClick={onLimit} className="border-hairline border-t">
        {limited ? (
          <>
            <Amount value={budget} signDisplay="never" whole /> month limit
          </>
        ) : (
          "Set a limit for the whole month"
        )}
      </LimitRow>
    </Card>
  );
}

/** What a day may cost, and where the month ends at this pace. */
function Ahead({
  outlook,
  budget,
  over,
  daysLeft,
}: {
  outlook: BudgetOutlook;
  budget: bigint;
  over: boolean;
  daysLeft: number;
}) {
  const perDay = BigInt(outlook.perDay ?? "0");
  const bills = BigInt(outlook.billsDue);
  const end = outlook.projected === null ? null : BigInt(outlook.projected);
  const forDays = `for ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`;

  return (
    <dl className="border-hairline grid grid-cols-2 gap-6 border-t pt-3 pb-3 lg:border-t-0 lg:pt-0">
      <div className="flex min-w-0 flex-col-reverse justify-end">
        <dt className="text-text-secondary text-sm">
          {bills > 0n ? (
            <>
              {perDay > 0n ? "after " : ""}
              <Amount value={bills} signDisplay="never" whole /> in bills
              {perDay > 0n ? "" : " to pay"}
            </>
          ) : (
            forDays
          )}
        </dt>
        <dd className="font-semibold">
          {perDay > 0n ? (
            <>
              <RollingAmount value={perDay.toString()} /> a day
            </>
          ) : over ? (
            "Nothing left"
          ) : (
            "Nothing spare"
          )}
        </dd>
      </div>
      <div className="flex min-w-0 flex-col-reverse justify-end">
        <dt className="text-text-secondary text-sm">
          {end === null ? "how it will end" : "at this pace"}
        </dt>
        <dd
          className={cn(
            "font-semibold",
            end !== null && end > budget && "text-expense",
          )}
        >
          {end === null ? (
            "Too early to say"
          ) : (
            <>
              <RollingAmount
                value={(end > budget ? end - budget : budget - end).toString()}
              />{" "}
              {end > budget ? "over" : "to spare"}
            </>
          )}
        </dd>
      </div>
    </dl>
  );
}

/** A row in a card that opens the month's limit. */
export function LimitRow({
  icon: Icon = Gauge,
  onClick,
  className,
  children,
}: {
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-13 w-full items-center gap-3 py-1 text-left",
        className,
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRight
        className="text-text-secondary size-[18px] shrink-0"
        aria-hidden
      />
    </button>
  );
}
