"use client";

import { ArrowDownLeft, ArrowUpRight } from "@/components/icons";

import { Amount } from "@/components/shared/amount";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";

/**
 * The hero over a filtered list: what exactly the list adds up to.
 *
 * The month card describes the whole month, so beside a list of food it
 * showed every rupee spent. With a filter on, this takes its place, over
 * every matching record (not just the page that has loaded), and says what
 * it covers: the range or the month, and how many records.
 */
export function FilteredHero({
  scope,
  totals,
}: {
  /** "December" or "1 Sep – 28 Dec". */
  scope: string;
  totals: { income: string; expense: string; records: number };
}) {
  const income = BigInt(totals.income);
  const expense = BigInt(totals.expense);
  // Spending is what a filtered list is usually asked about; a list of
  // income only shows income.
  const showIncome = expense === 0n && income > 0n;
  const months = totals.records === 1 ? "record" : "records";

  return (
    <HeroStat
      label={`${scope} · ${totals.records} ${months}`}
      value={
        <span className={showIncome ? "text-income" : undefined}>
          <Amount
            value={showIncome ? income : expense}
            signDisplay="never"
            whole
          />
        </span>
      }
      helper={showIncome ? "Came in" : "Spent"}
      split={
        income > 0n && expense > 0n ? (
          <>
            <HeroSplit
              tint="bg-income-soft"
              icon={<ArrowDownLeft className="size-3.5" />}
              label="Income"
              value={
                <span className="text-income">
                  +<Amount value={income} signDisplay="never" whole />
                </span>
              }
            />
            <HeroSplit
              tint="bg-expense-soft"
              icon={<ArrowUpRight className="size-3.5" />}
              label="Spent"
              value={
                <span className="text-expense">
                  −<Amount value={expense} signDisplay="never" whole />
                </span>
              }
            />
          </>
        ) : undefined
      }
    />
  );
}
