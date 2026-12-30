import * as React from "react";

import { Card } from "@/components/shared/surface";
import { cn } from "@/lib/utils";

/**
 * What a screen leads with: one card whose figure starts a sentence,
 * "₹40,072 a month, recurring", with what explains it underneath.
 */
export function HeroStat({
  label,
  value,
  tone = "default",
  trend,
  helper,
  split,
  children,
  className,
}: {
  /** The words after the figure. */
  label: React.ReactNode;
  /** The figure, usually an `<Amount>` or `<RollingAmount>`. */
  value: React.ReactNode;
  /** Red when the figure is bad news, green when it is money coming. */
  tone?: "default" | "expense" | "income";
  /** A pill under the figure: "Paused", "12% less than Oct". */
  trend?: React.ReactNode;
  /** One quiet line under the figure. */
  helper?: React.ReactNode;
  /** Two `HeroSplit`s, side by side under a hairline. */
  split?: React.ReactNode;
  /** A bar, a choice, a row that opens something. */
  children?: React.ReactNode;
  className?: string;
}) {
  const labelId = React.useId();
  // The figure starts the sentence, so the words after it do not.
  const words =
    typeof label === "string"
      ? label.charAt(0).toLowerCase() + label.slice(1)
      : label;

  return (
    <Card
      as="section"
      aria-labelledby={labelId}
      className={cn("px-4 pt-3 pb-3", className)}
    >
      <p
        className={cn(
          "amount-lead flex flex-wrap items-baseline gap-x-1.5 gap-y-1 leading-tight font-semibold",
          tone === "expense" && "text-expense",
          tone === "income" && "text-income",
        )}
      >
        <span className="text-[32px] leading-none font-extrabold tracking-[-0.03em]">
          {value}
        </span>
        <span id={labelId}>{words}</span>
      </p>
      {trend ? <div className="mt-2">{trend}</div> : null}
      {helper ? (
        <p className="text-text-secondary mt-1.5 text-sm">{helper}</p>
      ) : null}

      {children}

      {split ? (
        <dl className="border-hairline mt-3 grid grid-cols-2 gap-6 border-t pt-2.5">
          {split}
        </dl>
      ) : null}
    </Card>
  );
}

/** One half of the lead card's second row: a figure over what it is. */
export function HeroSplit({
  label,
  value,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end">
      <dt className="text-text-secondary text-sm">{label}</dt>
      <dd className="amount-lead font-semibold">{value}</dd>
    </div>
  );
}
