"use client";

import * as React from "react";

import Link from "next/link";

import { useLanding } from "@/components/home/landing";
import { ChevronRight } from "@/components/icons";
import { useRuleActions } from "@/components/recurring/use-rule-actions";
import { Amount } from "@/components/shared/amount";
import { DrawnCheck } from "@/components/shared/drawn-check";
import { SectionHeader } from "@/components/shared/section-header";
import type { ComingBill } from "@/lib/coming-up";
import { dayName } from "@/lib/day-name";

/**
 * The bills still to come. A recurring one is paid from here; a card bill or
 * a debt needs an account chosen, so it opens the screen that settles it.
 */
export function ComingUp({
  bills,
  total,
  later,
  setAside,
  today,
}: {
  bills: ComingBill[];
  /** Still to pay this month. Minor units, as text. */
  total: string;
  /** What falls just after the month ends, kept apart from it. */
  later: string;
  /** The card above already took this much off what a day may cost. */
  setAside: boolean;
  today: string;
}) {
  const { pending, payNow } = useRuleActions();
  const landing = useLanding();
  // Until the refresh takes the bill away, or moves it to its next day.
  const [paid, setPaid] = React.useState<string[]>([]);

  async function pay(bill: ComingBill, button: Element) {
    if (!bill.rule || pending) return;
    landing.from(button);
    // An Undo before the refresh lands: the bill never leaves the list, so
    // nothing else would take its Paid away.
    const result = await payNow(bill.rule, () =>
      setPaid((keys) => keys.filter((key) => key !== bill.key)),
    );
    if (!result) return;
    setPaid((keys) => [...keys, bill.key]);
    if (result.made) landing.saved(result.made);
  }

  // Paid stays up until the refresh has taken the bill away, and is then
  // forgotten, so an Undo brings the bill back under the same key, unpaid.
  const present = bills.map((bill) => bill.key).join(" ");
  React.useEffect(() => {
    const shown = present.split(" ");
    setPaid((keys) => {
      const left = keys.filter((key) => shown.includes(key));
      return left.length === keys.length ? keys : left;
    });
  }, [present]);

  const onlyLater = total === "0" && later !== "0";
  const unpaid = bills.filter((bill) => !paid.includes(bill.key)).length;

  return (
    <section aria-label="Coming up">
      <SectionHeader
        title="Coming up"
        // The row runs off the side, so the title says how many there are.
        count={`${unpaid} ${unpaid === 1 ? "bill" : "bills"}`}
        trailing={
          <span className="text-text-secondary text-sm">
            <Amount value={BigInt(onlyLater ? later : total)} whole />{" "}
            {onlyLater ? "next month" : setAside ? "set aside" : "this month"}
          </span>
        }
      />
      <ul className="slide-row">
        {bills.map((bill) => (
          <li
            key={bill.key}
            className="bg-surface rounded-card flex w-[268px] shrink-0 snap-start items-center gap-2 py-2 pr-2 pl-4 lg:w-full"
          >
            <Link
              href={bill.href}
              className="flex min-h-11 min-w-0 flex-1 flex-col justify-center"
            >
              <span className="truncate leading-[1.35] font-semibold">
                {bill.title}
              </span>
              <span className="text-text-secondary truncate text-sm leading-[1.35]">
                {dayName(bill.on, today)},{" "}
                {bill.times > 1 ? `${bill.times} × ` : ""}
                <Amount value={BigInt(bill.amount)} paise="trim" />
              </span>
            </Link>
            {!bill.rule ? (
              <ChevronRight
                className="text-text-secondary mr-1 size-[18px] shrink-0"
                aria-hidden="true"
              />
            ) : paid.includes(bill.key) ? (
              <span
                role="status"
                className="text-income flex min-h-11 items-center gap-2 px-3 font-semibold"
              >
                <DrawnCheck />
                Paid
              </span>
            ) : (
              <button
                type="button"
                disabled={pending}
                aria-label={`Mark paid: ${bill.title}`}
                onClick={(event) => void pay(bill, event.currentTarget)}
                className="bg-accent-soft text-accent rounded-control pressable min-h-11 shrink-0 px-3 text-sm font-semibold"
              >
                Mark paid
              </button>
            )}
          </li>
        ))}
      </ul>
      {total !== "0" && later !== "0" ? (
        <p className="text-text-secondary mt-2 px-1 text-sm">
          Then <Amount value={BigInt(later)} whole /> early next month
        </p>
      ) : null}
    </section>
  );
}
