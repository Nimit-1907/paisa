"use client";

import * as React from "react";

import { useCurrency } from "@/components/profile-provider";
import { useIsDesktop } from "@/hooks/use-media-query";
import { formatCompact, formatWith } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * The chart's colours, as variables rather than hex strings, so an SVG fill
 * follows light and dark without a theme hook or a re-render.
 */
export const CHART_COLORS = {
  ink: "var(--accent)",
  grid: "var(--hairline)",
  axis: "var(--text-secondary)",
} as const;

/**
 * Hover on a pointer, tap on a touchscreen.
 *
 * Recharts' default is hover, which on a phone means the tooltip appears
 * under the thumb that is covering it and then will not go away. Click is the
 * gesture that works on a touchscreen.
 */
export function useTooltipTrigger(): "hover" | "click" {
  return useIsDesktop() ? "hover" : "click";
}

/** Abbreviated money for an axis: ₹1.2K, ₹3.4L. */
export function useCompactMoney() {
  const currency = useCurrency();

  return React.useCallback(
    (minor: bigint | number | string, places?: number) =>
      formatCompact(BigInt(minor), {
        places,
        symbol: currency.symbol,
        decimals: currency.decimals,
      }),
    [currency.symbol, currency.decimals],
  );
}

export type TooltipRow = {
  label: string;
  /** Minor units as text. */
  value: string;
  color?: string;
};

/**
 * The tooltip body, styled like the rest of the app rather than like recharts.
 *
 * Amounts are shown in full here, this is the one place with room for them,
 * and the abbreviations on the axis are a reading aid, not the answer.
 */
export function ChartTooltip({
  title,
  rows,
  hint,
}: {
  title: string;
  rows: TooltipRow[];
  hint?: string;
}) {
  const currency = useCurrency();

  return (
    <div className="bg-surface text-text rounded-control border px-3 py-2 text-xs">
      <p className="font-semibold">{title}</p>

      <ul className="mt-1 space-y-0.5">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2">
            {row.color ? (
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
              />
            ) : null}
            <span className="text-text-secondary">{row.label}</span>
            <span className="amount ml-auto font-semibold tabular-nums">
              {formatWith(currency, BigInt(row.value), {
                signDisplay: "never",
              })}
            </span>
          </li>
        ))}
      </ul>

      {hint ? <p className="text-text-secondary mt-1">{hint}</p> : null}
    </div>
  );
}

/**
 * The same figures as a table, behind a disclosure.
 *
 * An SVG of a chart says nothing to a screen reader, and recharts' own
 * elements say less than nothing, a list of paths. The numbers were always
 * there; this is the honest way to offer them, and it is useful sighted too,
 * when the question is "what exactly was it" rather than "what shape is it".
 *
 * Closed by default: the chart is the point, the table is the fallback.
 */
export function ChartTable({
  caption,
  columns,
  rows,
  signed = false,
}: {
  caption: string;
  /** Column headings; the first labels the row, the rest are amounts. */
  columns: string[];
  /** One row per point: a label followed by minor-unit strings. */
  rows: { label: string; values: string[] }[];
  /** Keep the minus sign, a balance can be negative; a total cannot. */
  signed?: boolean;
}) {
  const currency = useCurrency();

  if (rows.length === 0) return null;

  return (
    <details>
      <summary className="text-accent rounded-control flex min-h-11 cursor-pointer list-none items-center justify-center text-sm font-semibold [&::-webkit-details-marker]:hidden">
        View as table
      </summary>

      <div className="max-h-64 overflow-y-auto pb-2">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="text-text-secondary sticky top-0 bg-panel">
            <tr>
              {columns.map((column, index) => (
                <th
                  key={column}
                  scope="col"
                  className={cn(
                    "py-2 font-semibold",
                    index === 0 ? "text-left" : "text-right",
                  )}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t">
                <th scope="row" className="py-2 text-left font-normal">
                  {row.label}
                </th>
                {row.values.map((value, index) => (
                  <td
                    key={columns[index + 1] ?? index}
                    className="amount py-2 text-right tabular-nums"
                  >
                    {formatWith(currency, BigInt(value), {
                      signDisplay: signed ? "auto" : "never",
                    })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
