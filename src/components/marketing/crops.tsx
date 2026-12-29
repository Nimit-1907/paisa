import type { FeatureId } from "@/app/(marketing)/_content";
import { MarkSvg } from "@/components/shared/brand-mark";
import { DateTile } from "@/components/shared/date-tile";
import { Tile } from "@/components/shared/tile";
import type { TintKey } from "@/lib/tokens";
import { cn } from "@/lib/utils";

/**
 * Small pieces of the real screens, for the public pages.
 *
 * Drawn from the app's own tiles and tokens rather than captured as images:
 * they stay sharp, follow the theme and cost no request on the one page
 * where the first paint is the whole job. When a screen changes its look,
 * these change with it.
 *
 * Decorative. Each sits beside a heading and a paragraph that say the same
 * thing in words, so a screen reader is better served skipping it than
 * hearing a list of invented amounts.
 */

/**
 * The rupee sign, drawn.
 *
 * The rupee sits outside the Latin subset the rest of this page needs, so a
 * handful of these characters pulled a second 85KB font file. The same mark
 * as a path costs nothing.
 */
export function Rupee() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="inline-block size-[0.8em] align-[-0.04em]"
    >
      <path d="M6 3h12" />
      <path d="M6 8h12" />
      <path d="m6 13 8.5 8" />
      <path d="M6 13h3" />
      <path d="M9 13c6.667 0 6.667-10 0-10" />
    </svg>
  );
}

export type SampleRow = {
  name: string;
  under: string;
  amount: string;
  icon: string;
  /** A category has a colour; an account does not. */
  tint?: TintKey;
};

/** A list row as the app draws it: tile, two lines, the amount. */
export function SampleRows({ rows }: { rows: SampleRow[] }) {
  return (
    <div className="divide-hairline divide-y">
      {rows.map((row) => (
        <div key={row.name} className="flex min-h-15 items-center gap-3">
          <Tile
            icon={row.icon}
            tint={row.tint}
            tinted={Boolean(row.tint)}
            size="sm"
          />
          <Words name={row.name} under={row.under} />
          <Figure>{row.amount}</Figure>
        </div>
      ))}
    </div>
  );
}

function Words({ name, under }: { name: string; under: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm leading-5 font-medium">
        {name}
      </span>
      <span className="text-text-secondary block truncate text-xs">
        {under}
      </span>
    </span>
  );
}

function Figure({ children }: { children: string }) {
  return (
    <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
      <Rupee />
      {children}
    </span>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="bg-background rounded-control pointer-events-none overflow-hidden border px-3 select-none"
    >
      {children}
    </div>
  );
}

/** A category's name, its figure and its bar. */
function BarRow({
  name,
  icon,
  tint,
  figure,
  used,
  tone = "bg-accent",
}: {
  name: string;
  icon: string;
  tint: TintKey;
  figure: React.ReactNode;
  used: number;
  tone?: string;
}) {
  return (
    <div className="flex min-h-15 items-center gap-3">
      <Tile icon={icon} tint={tint} tinted size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-sm leading-5">
          <span className="font-medium">{name}</span>
          {figure}
        </div>
        <div className="bg-surface-muted mt-1.5 h-1 overflow-hidden rounded-full">
          <div
            className={cn("h-full rounded-full", tone)}
            style={{ width: `${used}%` }}
          />
        </div>
      </div>
    </div>
  );
}

/** Activity: three records. */
export function TrackCrop() {
  return (
    <Frame>
      <SampleRows
        rows={[
          {
            name: "Morning chai",
            under: "Food, Cash",
            amount: "30",
            icon: "UtensilsCrossed",
            tint: "rose",
          },
          {
            name: "Metro to office",
            under: "Transport, Paytm Wallet",
            amount: "60",
            icon: "Bus",
            tint: "sky",
          },
          {
            name: "Vegetables",
            under: "Groceries, Cash",
            amount: "484",
            icon: "ShoppingBasket",
            tint: "peach",
          },
        ]}
      />
    </Frame>
  );
}

/** Budgets: one comfortable, one over, one nearly used. */
export function BudgetCrop() {
  return (
    <Frame>
      <BarRow
        name="Food"
        icon="UtensilsCrossed"
        tint="rose"
        used={62}
        figure={
          <span className="text-text-secondary text-xs">
            <Rupee />
            2,300 left
          </span>
        }
      />
      <BarRow
        name="Transport"
        icon="Bus"
        tint="sky"
        used={100}
        tone="bg-expense"
        figure={
          <span className="text-expense text-xs">
            Over by <Rupee />
            400
          </span>
        }
      />
      <BarRow
        name="Shopping"
        icon="ShoppingBag"
        tint="lilac"
        used={84}
        tone="bg-warning"
        figure={
          <span className="text-text-secondary text-xs">
            <Rupee />
            900 left
          </span>
        }
      />
    </Frame>
  );
}

/** Insights: where it went, largest first. */
function ChartsCrop() {
  return (
    <Frame>
      <BarRow
        name="Rent"
        icon="House"
        tint="peri"
        used={100}
        figure={<Figure>22,000</Figure>}
      />
      <BarRow
        name="Groceries"
        icon="ShoppingBasket"
        tint="peach"
        used={31}
        figure={<Figure>6,820</Figure>}
      />
      <BarRow
        name="Food"
        icon="UtensilsCrossed"
        tint="rose"
        used={17}
        figure={<Figure>3,740</Figure>}
      />
    </Frame>
  );
}

/** Accounts: the total as a sentence, and what is in it. */
function AccountsCrop() {
  return (
    <Frame>
      <p className="border-hairline border-b py-3 text-sm">
        <span className="text-2xl font-semibold tabular-nums">
          <Rupee />
          68,450
        </span>{" "}
        total balance
      </p>
      <SampleRows
        rows={[
          {
            name: "Savings account",
            under: "Bank",
            amount: "62,300",
            icon: "Landmark",
          },
          {
            name: "Cash",
            under: "In your pocket",
            amount: "4,150",
            icon: "Wallet",
          },
          {
            name: "Paytm Wallet",
            under: "Wallet",
            amount: "2,000",
            icon: "Smartphone",
          },
        ]}
      />
    </Frame>
  );
}

/** Recurring: what is due, and when. */
export function RecurringCrop() {
  const rows = [
    { day: "2027-01-01", name: "Rent", amount: "22,000" },
    { day: "2027-01-05", name: "Broadband", amount: "1,199" },
    { day: "2027-01-12", name: "Gym", amount: "1,500" },
  ];

  return (
    <Frame>
      <div className="divide-hairline divide-y">
        {rows.map((row) => (
          <div key={row.name} className="flex min-h-15 items-center gap-3">
            <DateTile day={row.day} />
            <Words name={row.name} under="Every month" />
            <Figure>{row.amount}</Figure>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/** A phone's home screen, with Paisa on it. */
function InstallCrop() {
  return (
    <Frame>
      <div className="grid grid-cols-4 justify-items-center gap-y-4 py-5">
        {Array.from({ length: 8 }, (_, index) =>
          index === 5 ? (
            <span key={index} className="flex flex-col items-center gap-1.5">
              <MarkSvg size={48} fill="var(--accent)" on="var(--on-accent)" />
              <span className="text-xs font-medium">Paisa</span>
            </span>
          ) : (
            <span key={index} className="flex flex-col items-center gap-2.5">
              <span className="bg-surface-muted rounded-toast size-12" />
              <span className="bg-surface-muted h-1.5 w-8 rounded-full" />
            </span>
          ),
        )}
      </div>
    </Frame>
  );
}

/** The piece of Paisa that goes with each feature. */
export const CROPS: Record<FeatureId, () => React.ReactNode> = {
  track: TrackCrop,
  budget: BudgetCrop,
  charts: ChartsCrop,
  accounts: AccountsCrop,
  recurring: RecurringCrop,
  install: InstallCrop,
};
