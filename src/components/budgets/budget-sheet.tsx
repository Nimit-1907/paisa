"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Check, Loader2, Trash2 } from "@/components/icons";
import { toast } from "@/lib/toast";

import { deleteBudget, setBudget } from "@/actions/budgets";
import { useCurrency } from "@/components/profile-provider";
import { AmountDisplay } from "@/components/records/amount-field";
import { CategoryGrid } from "@/components/shared/entry-pickers";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { minorToAmountText } from "@/lib/amount";
import { formatWith, friendlyAmount } from "@/lib/money";
import { PRESSABLE } from "@/lib/motion";
import type { BudgetHint } from "@/lib/queries/budgets";
import { cn } from "@/lib/utils";
import { APPLY_FORWARD_MONTHS } from "@/lib/schemas/budgets";

export type BudgetCategoryOption = {
  id: string;
  name: string;
  /** One of the eight Phase 14 tint keys. */
  tint: string | null;
  icon: string | null;
};

export type BudgetDraft = {
  categoryId: string;
  /** Minor units as text; empty when there is no budget yet. */
  amount: string;
  /** Whether this month's budget rolls over. */
  rollover?: boolean;
};

/**
 * Set or change one category's budget for the month on screen.
 *
 * The category grid is the same one the record sheet uses, filtered to
 * expenses, a budget on "Salary" is not a thing anyone means, and the
 * database refuses it anyway.
 */
export function BudgetSheet({
  open,
  onOpenChange,
  month,
  monthLabel,
  categories,
  draft,
  hints,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `yyyy-mm`. */
  month: string;
  /** "November 2026", for the copy. */
  monthLabel: string;
  categories: BudgetCategoryOption[];
  /** Null when adding from scratch. */
  draft: BudgetDraft | null;
  /** What each category has actually cost, for the suggestions. */
  hints: BudgetHint[];
}) {
  const router = useRouter();
  const currency = useCurrency();

  const [categoryId, setCategoryId] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [applyForward, setApplyForward] = React.useState(false);
  const [rollover, setRollover] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errorField, setErrorField] = React.useState<string | null>(null);

  /*
   * Two numbers worth offering: what this category cost last month, and what
   * it has averaged over three. Rounded to something somebody would choose,
   * de-duplicated when they round to the same figure, and absent entirely
   * for a category with no history, a suggestion of ₹500 based on nothing
   * is worse than no suggestion.
   */
  const hint = hints.find((entry) => entry.categoryId === categoryId);

  const suggestions = React.useMemo(() => {
    if (!hint) return [];

    const options = [
      {
        label: "last month",
        minor: friendlyAmount(BigInt(hint.lastMonth), currency.decimals),
      },
      {
        label: "3-month average",
        minor: friendlyAmount(
          BigInt(hint.threeMonthAverage),
          currency.decimals,
        ),
      },
    ].filter((option) => option.minor > 0n);

    return options.filter(
      (option, index) =>
        options.findIndex((other) => other.minor === option.minor) === index,
    );
  }, [hint, currency.decimals]);

  const draftKey = draft ? `${draft.categoryId}:${draft.amount}` : null;
  const editing = Boolean(draft?.amount);

  React.useEffect(() => {
    if (!open) return;

    setCategoryId(draft?.categoryId ?? "");
    setAmount(
      draft?.amount ? minorToAmountText(draft.amount, currency.decimals) : "",
    );
    setApplyForward(false);
    setRollover(draft?.rollover ?? false);
    setError(null);
    setErrorField(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draftKey]);

  async function save() {
    setSaving(true);
    setError(null);
    setErrorField(null);

    try {
      const result = await setBudget({
        categoryId,
        month,
        amount,
        applyForward,
        rollover,
      });

      if (!result.ok) {
        setError(result.error);
        setErrorField(result.field ?? null);
        toast.error(result.error);
        return;
      }

      toast.success(
        result.data.monthsWritten > 1
          ? `Budget set for ${result.data.monthsWritten} months`
          : "Budget set",
      );
      onOpenChange(false);
      router.refresh();
    } catch (thrown) {
      // Without this the sheet would sit on "Saving…" for ever.
      console.error("[budgets]", thrown);
      const message = "Could not save. Check your connection and try again.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);

    try {
      const result = await deleteBudget({ categoryId, month });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success("Budget removed");
      onOpenChange(false);
      router.refresh();
    } catch (thrown) {
      console.error("[budgets]", thrown);
      toast.error("Could not remove that. Check your connection.");
    } finally {
      setSaving(false);
    }
  }

  const canSave = categoryId !== "" && amount.trim() !== "";

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit budget" : "Set a budget"}
      description={`A monthly limit for ${monthLabel}.`}
    >
      <SheetBody>
        {draft ? null : (
          <CategoryGrid
            categories={categories.map((category) => ({
              ...category,
              kind: "expense" as const,
            }))}
            value={categoryId}
            onChange={setCategoryId}
            error={
              errorField === "categoryId" ? (error ?? undefined) : undefined
            }
          />
        )}

        {suggestions.length > 0 ? (
          <div className="space-y-1.5">
            <Label id="budget-suggestions">Suggested</Label>
            <div
              role="group"
              aria-labelledby="budget-suggestions"
              className="flex flex-wrap gap-1.5"
            >
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion.label}
                  type="button"
                  onClick={() =>
                    setAmount(
                      minorToAmountText(suggestion.minor, currency.decimals),
                    )
                  }
                  className={cn(
                    PRESSABLE,
                    "bg-surface-muted hoverable:bg-hairline flex h-11 items-center gap-2 rounded-full px-3 text-sm",
                  )}
                >
                  <span className="amount font-semibold">
                    {formatWith(currency, suggestion.minor, {
                      signDisplay: "never",
                      whole: true,
                    })}
                  </span>
                  <span className="text-text-secondary text-sm">
                    {suggestion.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* The same keypad the record sheet uses, for the same reason: a
            budget is often worked out rather than known, "about 7000, call
            it 7500", and the arithmetic belongs in the field. */}
        <AmountDisplay
          value={amount}
          onChange={setAmount}
          tone="neutral"
          focusOnOpen
          invalid={errorField === "amount"}
          error={errorField === "amount" ? (error ?? undefined) : undefined}
        />

        <label className="hoverable:bg-surface-muted flex min-h-11 cursor-pointer items-start gap-3 rounded-control border p-3 transition-colors">
          <input
            type="checkbox"
            checked={rollover}
            onChange={(event) => setRollover(event.target.checked)}
            className="accent-primary mt-0.5 size-5 shrink-0"
          />
          <span className="min-w-0">
            <span className="text-sm font-semibold">
              Roll over what is left
            </span>
            <span className="text-text-secondary mt-0.5 block text-sm">
              What this month leaves is added to next month&apos;s limit, and an
              overspend is taken off it.
            </span>
          </span>
        </label>

        <label className="hoverable:bg-surface-muted flex min-h-11 cursor-pointer items-start gap-3 rounded-control border p-3 transition-colors">
          <input
            type="checkbox"
            checked={applyForward}
            onChange={(event) => setApplyForward(event.target.checked)}
            className="accent-primary mt-0.5 size-5 shrink-0"
          />
          <span className="min-w-0">
            <span className="text-sm font-semibold">
              Apply to all future months
            </span>
            <span className="text-text-secondary mt-0.5 block text-sm">
              Copies this limit into the next {APPLY_FORWARD_MONTHS} months,
              stopping at any month you have already set to something else.
            </span>
          </span>
        </label>

        {error && !errorField ? (
          <p role="alert" className="text-expense text-sm">
            {error}
          </p>
        ) : null}

        {editing ? (
          <div className="border-t pt-4">
            <Button
              variant="outline"
              size="touch"
              className="text-expense hoverable:text-expense w-full"
              disabled={saving}
              onClick={() => void remove()}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove this budget
            </Button>
          </div>
        ) : null}
      </SheetBody>

      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          onClick={() => onOpenChange(false)}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button
          size="main"
          className="flex-1"
          onClick={() => void save()}
          disabled={saving || !canSave}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-4" aria-hidden="true" />
          )}
          Save budget
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
