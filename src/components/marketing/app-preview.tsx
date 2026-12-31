import { Card } from "@/components/shared/surface";
import {
  ChartPie,
  House,
  type Icon,
  LayoutGrid,
  Plus,
  Receipt,
  Wallet,
} from "@/components/icons";
import {
  Rupee,
  type SampleRow,
  SampleRows,
} from "@/components/marketing/crops";
import { cn } from "@/lib/utils";

/**
 * Home, drawn small, for the landing page.
 *
 * Markup rather than a screenshot: it follows the theme, stays sharp and
 * weighs nothing. Decorative, everything it shows is said in words beside
 * it, so the whole thing is hidden from assistive tech.
 *
 * The figures add up: 21,940 left, less 490 in bills, over 13 days is 1,650
 * a day, and the two records of today come to 440.
 */
export function AppPreview() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none mx-auto w-[300px] max-w-full select-none"
    >
      <div className="border-hairline bg-background overflow-hidden rounded-[2rem] border-[6px]">
        <div className="space-y-2 p-3">
          <div className="px-1 pt-1">
            <p className="text-lg leading-6 font-extrabold">December</p>
            <p className="text-text-secondary text-xs">12 days left</p>
          </div>

          <div className="bg-hero text-on-hero rounded-card p-4">
            <p className="text-sm">
              <span className="text-[28px] leading-8 font-semibold tabular-nums">
                <Rupee />
                21,940
              </span>{" "}
              left to spend
            </p>
            <p className="text-xs">
              <Rupee />
              1,650 a day is safe, bills set aside
            </p>
            <div className="relative mt-5 flex h-14 items-end gap-0.5">
              {DAYS.map((spent, index) => (
                <span
                  key={index}
                  className={cn(
                    "min-h-1 flex-1 rounded-[3px]",
                    index === TODAY
                      ? "bg-on-hero"
                      : index > TODAY
                        ? "bg-on-hero/22"
                        : "bg-on-hero/55",
                  )}
                  style={{ height: `${spent}%` }}
                />
              ))}
              <span className="border-on-hero/70 absolute inset-x-0 bottom-[42%] border-t">
                <span className="absolute right-0 bottom-1 text-xs leading-4 font-semibold">
                  <Rupee />
                  1,650 a day
                </span>
              </span>
            </div>
            <p className="mt-3 flex justify-between text-xs">
              <span>Today</span>
              <span className="font-semibold">
                <Rupee />
                440 spent
              </span>
            </p>
          </div>

          <Card className="flex items-center gap-2 px-4 py-3 text-sm">
            <Wallet className="size-[18px]" />
            <span>
              <span className="font-semibold tabular-nums">
                <Rupee />
                68,450
              </span>{" "}
              <span className="text-text-secondary">available</span>
            </span>
          </Card>

          <Card className="px-3">
            <SampleRows rows={ROWS} />
          </Card>

          <div className="flex items-center gap-1">
            <div className="bg-dock shadow-float grid h-13 min-w-0 flex-1 grid-cols-4 rounded-full p-1">
              {TABS.map(({ label, icon: TabIcon }, index) => (
                <span
                  key={label}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-full text-[11px] leading-4",
                    index === 0
                      ? "bg-accent-soft text-accent font-semibold"
                      : "text-text-secondary",
                  )}
                >
                  <TabIcon className="size-4" />
                  {label}
                </span>
              ))}
            </div>
            <span className="bg-cta text-on-cta flex size-12 shrink-0 items-center justify-center rounded-full">
              <Plus className="size-5" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const TODAY = 18;

/** An ordinary month: each day as a percent of the card's height. */
const DAYS = [
  18, 62, 12, 8, 46, 24, 38, 40, 10, 8, 32, 16, 71, 24, 32, 8, 45, 28, 11, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

const TABS: { label: string; icon: Icon }[] = [
  { label: "Home", icon: House },
  { label: "Activity", icon: Receipt },
  { label: "Insights", icon: ChartPie },
  { label: "More", icon: LayoutGrid },
];

const ROWS: SampleRow[] = [
  {
    name: "Vegetables",
    under: "Groceries, Cash",
    amount: "380",
    icon: "ShoppingBasket",
    tint: "peach",
  },
  {
    name: "Metro to office",
    under: "Transport, Paytm Wallet",
    amount: "60",
    icon: "Bus",
    tint: "sky",
  },
];
