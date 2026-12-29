"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Trash2 } from "@/components/icons";
import { toast } from "@/lib/toast";

import { removeMonthLimit, setMonthLimit } from "@/actions/budgets";
import { useCurrency } from "@/components/profile-provider";
import { AmountDisplay } from "@/components/records/amount-field";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { minorToAmountText } from "@/lib/amount";

/**
 * The limit for a whole month, beside the category budgets.
 *
 * With one set, the Budgets hero compares everything spent this month with
 * it, rent and all, instead of the sum of category budgets.
 */
export function MonthLimitSheet({
  open,
  onOpenChange,
  month,
  monthLabel,
  current,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `yyyy-mm`. */
  month: string;
  monthLabel: string;
  /** Minor units as text, or null when the month has none. */
  current: string | null;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const [amount, setAmount] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setAmount(
      current ? minorToAmountText(BigInt(current), currency.decimals) : "",
    );
    setError(null);
  }, [open, current, currency.decimals]);

  async function run(
    work: () => Promise<{ ok: boolean; error?: string }>,
    done: string,
  ) {
    setSaving(true);
    setError(null);
    try {
      const result = await work();
      if (!result.ok) {
        setError(result.error ?? "Could not save that.");
        toast.error(result.error ?? "Could not save that.");
        return;
      }
      toast.success(done);
      onOpenChange(false);
      router.refresh();
    } catch {
      const message = "Could not save that. Check your connection.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={current ? "Change the month's limit" : "Set a limit for the month"}
      description={`Everything spent in ${monthLabel}, every category included.`}
    >
      <SheetBody>
        <AmountDisplay
          value={amount}
          onChange={setAmount}
          tone="neutral"
          focusOnOpen
          invalid={error !== null}
          error={error ?? undefined}
        />

        {current ? (
          <div className="border-t pt-4">
            <Button
              variant="outline"
              size="touch"
              className="text-expense hoverable:text-expense w-full"
              disabled={saving}
              onClick={() =>
                void run(
                  () => removeMonthLimit({ month }),
                  "Month limit removed",
                )
              }
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove the month&apos;s limit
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
          disabled={saving || amount.trim() === ""}
          onClick={() =>
            void run(
              () => setMonthLimit({ month, amount }),
              "Month limit saved",
            )
          }
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-4" aria-hidden="true" />
          )}
          Save limit
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
