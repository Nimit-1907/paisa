"use client";

import * as React from "react";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/shared/surface";
import {
  CHART_COLORS,
  ChartTable,
  ChartTooltip,
  useCompactMoney,
  useTooltipTrigger,
} from "@/components/analysis/chart-shell";
import { ChevronDown } from "@/components/icons";
import { SectionHeader } from "@/components/shared/section-header";
import { Deferred } from "@/components/shared/deferred";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { bucketLabel, bucketTitle } from "@/lib/period";
import type { BalancePoint } from "@/lib/queries/analysis";
import { cn } from "@/lib/utils";

export type BalanceAccount = {
  id: string;
  name: string;
  /** Carried from the accounts query; the menu draws only the tint. */
  icon: string | null;
  /** One of the sixteen tint keys, the tile beside the name in the menu. */
  tint: string | null;
};

/**
 * What the balance did over the period.
 *
 * An area rather than a bare line: the shape of "going up" or "going down" is
 * the whole message, and the fill makes it legible at 200px tall on a phone.
 *
 * The y-axis is not forced to zero. A balance that moves between ₹30,000 and
 * ₹34,000 would be a flat line against a zero baseline, which is exactly the
 * information someone opened this chart for.
 */
export function BalanceLine({
  points,
  bucket,
  accounts,
  accountId,
  today,
}: {
  points: BalancePoint[];
  bucket: "day" | "month";
  accounts: BalanceAccount[];
  /** Null means every account counted in the total. */
  accountId: string | null;
  today: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const compact = useCompactMoney();
  const trigger = useTooltipTrigger();

  const data = React.useMemo(
    () =>
      // Up to today: after it the line only repeats itself.
      points
        .filter((point, index) => index === 0 || point.on <= today)
        .map((point) => ({
          on: point.on,
          label: bucketLabel(point.on, bucket, true),
          balance: Number(BigInt(point.balance)),
          balanceMinor: point.balance,
        })),
    [points, bucket, today],
  );

  const selected = accounts.find((account) => account.id === accountId);

  function choose(id: string | null) {
    const next = new URLSearchParams(params.toString());
    if (id) next.set("a", id);
    else next.delete("a");

    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const negative = data.some((point) => point.balance < 0);

  // Three lines: the highest, the lowest and halfway. With as many decimals
  // as keep their names apart, for a balance that hardly moved.
  const values = data.map((point) => point.balance);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const ticks = [...new Set([low, Math.round((low + high) / 2), high])];
  const places =
    [1, 2, 3].find(
      (count) =>
        new Set(ticks.map((tick) => compact(tick, count))).size ===
        ticks.length,
    ) ?? 3;
  const room = Math.max(1, Math.ceil((high - low) * 0.12));

  const ends = [data[0]?.on, data.at(-1)?.on];
  const endName = (on: string) =>
    on === today ? "Today" : bucketLabel(on, bucket, true);

  return (
    <section aria-label="Balance" className="mt-4 min-w-0 lg:col-span-2">
      <SectionHeader
        title="Balance"
        trailing={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="touch"
                className="text-accent -mr-1 min-w-0 gap-1 px-1 text-sm"
                aria-label={`${selected?.name ?? "All accounts"}. Choose an account`}
              >
                <span className="truncate">
                  {selected?.name ?? "All accounts"}
                </span>
                <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem
                className="min-h-11 px-2"
                onSelect={() => choose(null)}
              >
                <span className={cn(!accountId && "font-semibold")}>
                  All accounts
                </span>
              </DropdownMenuItem>

              {accounts.map((account) => (
                <DropdownMenuItem
                  key={account.id}
                  className="min-h-11 gap-2 px-2"
                  onSelect={() => choose(account.id)}
                >
                  <span
                    className={cn(
                      "truncate",
                      account.id === accountId && "font-semibold",
                    )}
                  >
                    {account.name}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <Card className="px-4 pt-3 pb-1">
        {/* The table below carries these numbers; recharts' own SVG would
          read out as a list of paths. */}
        <div aria-hidden="true">
          <Deferred placeholderClassName="h-[180px]">
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart
                data={data}
                margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
                // Focusable by default, and this one is hidden in favour of the
                // table underneath it.
                tabIndex={-1}
              >
                <defs>
                  <linearGradient id="balance-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={CHART_COLORS.ink}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="100%"
                      stopColor={CHART_COLORS.ink}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  vertical={false}
                  stroke={CHART_COLORS.grid}
                  horizontalValues={ticks}
                />
                <XAxis
                  dataKey="on"
                  ticks={ends.filter((on) => on !== undefined)}
                  interval={0}
                  tickLine={false}
                  axisLine={false}
                  tick={({ x, y, payload }) => (
                    <text
                      x={x}
                      y={y}
                      dy={12}
                      fontSize={12}
                      fill={CHART_COLORS.axis}
                      textAnchor={
                        data.length === 1
                          ? "middle"
                          : payload.value === ends[0]
                            ? "start"
                            : "end"
                      }
                    >
                      {endName(payload.value)}
                    </text>
                  )}
                  height={22}
                />
                <YAxis
                  width={56}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: CHART_COLORS.axis }}
                  ticks={ticks}
                  interval={0}
                  // Not from zero, and a little room so the line never sits
                  // on the top or bottom edge of the plot.
                  domain={[low - room, high + room]}
                  tickFormatter={(value: number) => compact(value, places)}
                />

                <Tooltip
                  trigger={trigger}
                  cursor={{ stroke: CHART_COLORS.ink, strokeDasharray: "3 3" }}
                  wrapperStyle={{ outline: "none", zIndex: 20 }}
                  content={({ active, payload }) => {
                    const point = payload?.[0]?.payload as
                      (typeof data)[number] | undefined;
                    if (!active || !point) return null;

                    return (
                      <ChartTooltip
                        title={bucketTitle(point.on, bucket)}
                        rows={[
                          {
                            label: "Balance",
                            value: point.balanceMinor,
                            color: CHART_COLORS.ink,
                          },
                        ]}
                      />
                    );
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="balance"
                  stroke={CHART_COLORS.ink}
                  strokeWidth={2}
                  fill="url(#balance-fill)"
                  isAnimationActive={false}
                  // One day has no line to draw.
                  dot={data.length === 1}
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Deferred>
        </div>

        {negative ? (
          <p className="text-expense mt-1 text-sm">
            The balance went below zero during this period.
          </p>
        ) : null}

        <ChartTable
          caption={`Running balance for ${selected ? selected.name : "all accounts"}, ${bucket === "day" ? "day by day" : "month by month"}`}
          columns={[bucket === "day" ? "Day" : "Month", "Balance"]}
          rows={data.map((point) => ({
            label: point.label,
            values: [point.balanceMinor],
          }))}
          signed
        />
      </Card>
    </section>
  );
}
