import { MonthRibbon } from "@/components/home/month-ribbon";
import { RollingAmount } from "@/components/shared/rolling-amount";
import { TriangleAlert } from "@/components/icons";
import type { RibbonDay } from "@/lib/month-ribbon";
import { cn } from "@/lib/utils";

/**
 * What the screen leads with: one figure, what a day may cost, and the
 * month as a row of bars, on the one block of violet.
 */
export function MonthCard({
  label,
  figure,
  words,
  over = false,
  isBalance = false,
  note,
  ribbon,
  line,
  today,
}: {
  /** Names the card, "Left to spend". */
  label: string;
  /** Minor units, as text; never below zero, the words say which way. */
  figure: string;
  words: string;
  /** Past the budget: said in red on white, with an icon. */
  over?: boolean;
  /** The figure is the balance, for a month with no budget. */
  isBalance?: boolean;
  note?: React.ReactNode;
  /** Left out before anything is recorded. */
  ribbon: RibbonDay[] | null;
  line: string | null;
  today: string;
}) {
  // Counted as it is drawn, symbol and commas included: past eight, 40px
  // and its words do not share a line at 360px.
  const long = BigInt(figure) >= 10_000_000n;
  return (
    <section
      aria-label={label}
      className="amount-lead bg-hero text-on-hero rounded-card px-4 pt-5 pb-2"
    >
      <p className="text-lg leading-[1.1] break-words">
        <span
          data-home-balance={isBalance ? "" : undefined}
          className={cn(
            "mr-[3px] font-semibold tracking-[-0.02em]",
            long ? "text-[34px]" : "text-[40px]",
          )}
        >
          <RollingAmount value={figure} />
        </span>{" "}
        {over ? (
          <span className="bg-background text-expense rounded-segment inline-flex items-center gap-1 py-[5px] pr-3 pl-[7px] align-[5px] text-base font-semibold">
            <TriangleAlert className="size-[22px]" aria-hidden="true" />
            {words}
          </span>
        ) : (
          <span className="whitespace-nowrap max-[380px]:text-base">
            {words}
          </span>
        )}
      </p>
      {note ? <p className="mt-1 min-h-[22px]">{note}</p> : null}
      {ribbon ? (
        <MonthRibbon ribbon={ribbon} line={line} today={today} />
      ) : null}
    </section>
  );
}
