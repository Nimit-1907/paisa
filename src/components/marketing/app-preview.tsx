import {
  ChartPie,
  House,
  type Icon,
  LayoutGrid,
  Plus,
  Receipt,
} from "@/components/icons";
import { Rupee } from "@/components/marketing/crops";
import { DynamicIcon } from "@/components/shared/dynamic-icon";
import { cn } from "@/lib/utils";

/**
 * Home, drawn small, for the landing page.
 *
 * Markup rather than a screenshot: it follows the theme, stays sharp and
 * weighs nothing. Decorative, everything it shows is said in words beside
 * it, so the whole thing is hidden from assistive tech.
 */
export function AppPreview() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none mx-auto w-[260px] select-none sm:w-[300px]"
    >
      <div className="border-hairline bg-background overflow-hidden rounded-[2rem] border-[6px]">
        <div className="space-y-2.5 p-3 pb-2">
          <div>
            <p className="text-sm leading-tight font-extrabold">December</p>
            <p className="text-text-secondary text-[10px]">12 days left</p>
          </div>

          <div className="bg-hero text-on-hero rounded-card p-3">
            <p className="text-[10px]">Right now</p>
            <p className="text-2xl leading-tight font-semibold tracking-tight">
              <Rupee />
              1,89,050 <span className="text-xs font-medium">available</span>
            </p>
            <div className="mt-3 flex h-9 items-end gap-[2px]">
              {DAYS.map((spent, index) => (
                <span
                  key={index}
                  className={cn(
                    "bg-on-hero flex-1 rounded-[1px]",
                    index === TODAY
                      ? "opacity-100"
                      : index > TODAY
                        ? "opacity-25"
                        : "opacity-60",
                  )}
                  style={{ height: `${index > TODAY ? 6 : spent}%` }}
                />
              ))}
            </div>
            <p className="mt-2 flex justify-between text-[10px]">
              <span>Today</span>
              <span className="font-semibold">
                <Rupee />
                440 spent
              </span>
            </p>
          </div>

          <div className="bg-surface rounded-card p-3">
            <p className="text-lg leading-tight font-semibold tracking-tight">
              <Rupee />
              21,940{" "}
              <span className="text-text-secondary text-xs font-medium">
                left to spend
              </span>
            </p>
            <div className="bg-bar-muted mt-2 h-1.5 overflow-hidden rounded-full">
              <div className="bg-accent h-full w-[62%] rounded-full" />
            </div>
          </div>

          <div className="divide-hairline divide-y">
            {ROWS.map((row) => (
              <div key={row.name} className="flex items-center gap-2 py-2">
                <span className="bg-surface-muted flex size-7 shrink-0 items-center justify-center rounded-[9px]">
                  <DynamicIcon name={row.icon} className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">
                    {row.name}
                  </span>
                  <span className="text-text-secondary block truncate text-[10px]">
                    {row.account}
                  </span>
                </span>
                <span className="amount text-xs font-semibold">
                  −<Rupee />
                  {row.amount}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="bg-dock shadow-float grid h-11 flex-1 grid-cols-4 rounded-full p-1">
              {TABS.map(({ label, icon: TabIcon }, index) => (
                <span
                  key={label}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-full text-[8px]",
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
            <span className="bg-accent text-on-accent flex size-11 items-center justify-center rounded-full">
              <Plus className="size-5" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const TODAY = 18;

/** An ordinary month, as percents of its busiest day. */
const DAYS = [
  18, 62, 12, 8, 46, 24, 48, 40, 10, 8, 32, 16, 71, 24, 32, 8, 45, 28, 22, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

const TABS: { label: string; icon: Icon }[] = [
  { label: "Home", icon: House },
  { label: "Activity", icon: Receipt },
  { label: "Insights", icon: ChartPie },
  { label: "More", icon: LayoutGrid },
];

const ROWS = [
  {
    name: "Groceries",
    account: "Paytm Wallet",
    amount: "400",
    icon: "ShoppingBasket",
  },
  { name: "Transport", account: "Metro card", amount: "60", icon: "Bus" },
];
