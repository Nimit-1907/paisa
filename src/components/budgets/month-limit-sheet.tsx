"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { removeMonthLimit, setMonthLimit } from "@/actions/budgets";
import { LimitSheet, useSave } from "@/components/budgets/limit-sheet";
import { useCurrency } from "@/components/profile-provider";
import { minorToAmountText } from "@/lib/amount";
import { formatWith, tryToMinor } from "@/lib/money";

/**
 * The limit for a whole month, beside the category budgets.
 *
 * With one set, the card at the top compares everything spent this month
 * with it, rent and all, instead of the sum of category budgets.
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
  const { saving, error, setError, run, tell } = useSave();
  const [amount, setAmount] = React.useState("");
  const [prefilled, setPrefilled] = React.useState(false);
  const before = current
    ? minorToAmountText(BigInt(current), currency.decimals)
    : "";

  React.useEffect(() => {
    if (!open) return;
    setAmount(before);
    setPrefilled(before !== "");
    setError(null);
    // Filled in when it opens, and left alone by a refresh behind it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function finish(
    work: () => ReturnType<typeof setMonthLimit>,
    said: string,
  ) {
    if (!(await run(work))) return;
    tell(said, () => {
      void run(() =>
        before
          ? setMonthLimit({ month, amount: before })
          : removeMonthLimit({ month }),
      ).then((done) => {
        if (done) router.refresh();
      });
    });
    onOpenChange(false);
    router.refresh();
  }

  return (
    <LimitSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Month limit"
      description={`Everything spent in ${monthLabel}, every category`}
      amount={amount}
      prefilled={prefilled}
      onAmount={(next) => {
        setAmount(next);
        setPrefilled(false);
        setError(null);
      }}
      saving={saving}
      error={error}
      onSave={() =>
        void finish(
          () => setMonthLimit({ month, amount }),
          `Month limit is ${formatWith(currency, tryToMinor(amount, currency.decimals) ?? 0n, { signDisplay: "never", whole: true })}`,
        )
      }
      onRemove={
        current
          ? () =>
              void finish(
                () => removeMonthLimit({ month }),
                "Month limit removed",
              )
          : null
      }
    />
  );
}
