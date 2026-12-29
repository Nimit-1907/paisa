"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { deleteBudget, setBudget } from "@/actions/budgets";
import { LimitSheet, useSave } from "@/components/budgets/limit-sheet";
import { useCurrency } from "@/components/profile-provider";
import { Tile } from "@/components/shared/tile";
import { Switch } from "@/components/ui/switch";
import { minorToAmountText } from "@/lib/amount";
import { formatWith, friendlyAmount, tryToMinor } from "@/lib/money";
import type { BudgetHint, BudgetLine } from "@/lib/queries/budgets";
import { APPLY_FORWARD_MONTHS } from "@/lib/schemas/budgets";
import { cn } from "@/lib/utils";

export type BudgetCategoryOption = {
  id: string;
  name: string;
  /** One of the eight Phase 14 tint keys. */
  tint: string | null;
  icon: string | null;
};

/** Set or change one category's budget for the month on screen. */
export function BudgetSheet({
  open,
  onOpenChange,
  month,
  monthLabel,
  isPastMonth,
  categories,
  line,
  hints,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `yyyy-mm`. */
  month: string;
  /** "November", or "November 2025" from another year. */
  monthLabel: string;
  isPastMonth: boolean;
  /** The categories with no budget this month yet. */
  categories: BudgetCategoryOption[];
  /** The budget being changed, or null for a new one. */
  line: BudgetLine | null;
  /** What each category has actually cost, for the suggestions. */
  hints: BudgetHint[];
}) {
  const router = useRouter();
  const currency = useCurrency();
  const { saving, error, setError, run, tell } = useSave();

  const [categoryId, setCategoryId] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [prefilled, setPrefilled] = React.useState(false);
  const [rollover, setRollover] = React.useState(false);
  const [applyForward, setApplyForward] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setCategoryId(line?.categoryId ?? "");
    setAmount(
      line ? minorToAmountText(BigInt(line.base), currency.decimals) : "",
    );
    setPrefilled(line !== null);
    setRollover(line?.rollover ?? false);
    setApplyForward(false);
    setError(null);
    // Filled in when it opens, and left alone by a refresh behind it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function type(next: string, filled = false) {
    setAmount(next);
    setPrefilled(filled);
    setError(null);
  }

  /*
   * Two numbers worth offering: what this category cost last month, and what
   * it has averaged over three. Rounded to something somebody would choose,
   * one of them when they round to the same figure, and neither for a
   * category with no history.
   */
  const hint = hints.find((entry) => entry.categoryId === categoryId);
  const suggestions = [
    { label: "last month", from: hint?.lastMonth },
    { label: "usual", from: hint?.threeMonthAverage },
  ]
    .map(({ label, from }) => ({
      label,
      minor: friendlyAmount(BigInt(from ?? "0"), currency.decimals),
    }))
    .filter(
      ({ minor }, index, all) =>
        minor > 0n && all.findIndex((other) => other.minor === minor) === index,
    );

  const name =
    line?.name ??
    categories.find((category) => category.id === categoryId)?.name ??
    "";

  /** Puts back what was there before: the old budget, or none. */
  function undo() {
    void run(() =>
      line
        ? setBudget({
            categoryId: line.categoryId,
            month,
            amount: minorToAmountText(BigInt(line.base), currency.decimals),
            rollover: line.rollover,
          })
        : deleteBudget({ categoryId, month }),
    ).then((done) => {
      if (done) router.refresh();
    });
  }

  async function save() {
    let months = 1;
    const done = await run(async () => {
      const result = await setBudget({
        categoryId,
        month,
        amount,
        applyForward,
        rollover,
      });
      if (result.ok) months = result.data.monthsWritten;
      return result;
    });
    if (!done) return;
    const minor = tryToMinor(amount, currency.decimals) ?? 0n;
    const said = `${name} budget is ${formatWith(currency, minor, { signDisplay: "never", whole: true })}`;
    // A run of months is not one step to take back.
    if (months > 1) tell(`${said} for ${months} months`);
    else tell(said, undo);
    onOpenChange(false);
    router.refresh();
  }

  async function remove() {
    if (!(await run(() => deleteBudget({ categoryId, month })))) return;
    tell(`${name} budget removed`, undo);
    onOpenChange(false);
    router.refresh();
  }

  return (
    <LimitSheet
      open={open}
      onOpenChange={onOpenChange}
      title={line ? `${line.name} budget` : "Set a budget"}
      description={
        line
          ? `${formatWith(currency, BigInt(line.spent), { signDisplay: "never", whole: true })} spent in ${monthLabel}${isPastMonth ? "" : " so far"}`
          : undefined
      }
      above={
        line ? null : (
          <CategoryPills
            categories={categories}
            value={categoryId}
            onChange={(id) => {
              setCategoryId(id);
              setError(null);
            }}
          />
        )
      }
      amount={amount}
      prefilled={prefilled}
      onAmount={type}
      missing={categoryId ? null : "Choose a category"}
      saving={saving}
      error={error}
      onSave={() => void save()}
      onRemove={line ? () => void remove() : null}
    >
      {suggestions.length > 0 ? (
        <div
          role="group"
          aria-label="Suggested"
          className="flex flex-wrap justify-center gap-2 pb-1"
        >
          {suggestions.map(({ label, minor }) => {
            const text = minorToAmountText(minor, currency.decimals);
            const on = amount === text;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => type(text, true)}
                className={cn(
                  "pressable rounded-segment flex h-11 items-center gap-2 px-4 text-sm font-semibold",
                  on ? "chosen" : "bg-surface",
                )}
              >
                {formatWith(currency, minor, {
                  signDisplay: "never",
                  whole: true,
                })}
                <span className="text-text-secondary font-medium">{label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div>
        <SwitchRow
          label="Roll over what is left"
          description="Added to next month. An overspend is taken off."
          checked={rollover}
          onChange={setRollover}
        />
        <SwitchRow
          label={`Use for the next ${APPLY_FORWARD_MONTHS} months`}
          description="Stops at a month you set yourself."
          checked={applyForward}
          onChange={setApplyForward}
        />
      </div>
    </LimitSheet>
  );
}

/** One line to slide along, so the amount and its keys stay on screen. */
function CategoryPills({
  categories,
  value,
  onChange,
}: {
  categories: BudgetCategoryOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Category"
      // vaul would take a sideways slide for a drag of the sheet.
      data-vaul-no-drag=""
      className="-mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none]"
    >
      {categories.map((category) => {
        const on = category.id === value;
        return (
          <button
            key={category.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(category.id)}
            className={cn(
              "pressable rounded-segment flex h-11 shrink-0 items-center gap-2 pr-4 pl-1.5 text-sm font-semibold",
              on ? "chosen" : "bg-surface",
            )}
          >
            <Tile
              tinted
              size="sm"
              tint={category.tint}
              icon={category.icon}
              className="rounded-full"
            />
            {category.name}
          </button>
        );
      })}
    </div>
  );
}

/** A switch whose whole row is the target; it explains itself once it is on. */
function SwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const id = React.useId();
  return (
    <label
      htmlFor={id}
      className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-base font-normal"
    >
      <span>
        {label}
        {checked ? (
          <span className="text-text-secondary block text-sm">
            {description}
          </span>
        ) : null}
      </span>
      <Switch
        id={id}
        aria-label={label}
        checked={checked}
        onCheckedChange={onChange}
      />
    </label>
  );
}
