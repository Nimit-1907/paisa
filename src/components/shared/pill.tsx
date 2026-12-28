import { type TintKey } from "@/lib/tokens";
import { cn } from "@/lib/utils";

/**
 * The small rounded labels: a trend, a status, a tag.
 *
 * Two kinds, and no third. A **tinted** pill borrows one of the eight soft
 * backgrounds and takes a money colour or plain ink on top; a **quiet** one
 * is the muted surface with secondary text. Anything that needs more
 * emphasis than those is not a pill, it is a button.
 */

const TONE: Record<string, string> = {
  income: "bg-income-soft text-income",
  expense: "bg-expense-soft text-expense",
  transfer: "bg-surface-muted text-text-secondary",
  warning: "bg-warning-soft text-warning",
  accent: "bg-accent-soft text-accent",
  quiet: "bg-surface-muted text-text-secondary",
};

export type PillTone = keyof typeof TONE;

export function Pill({
  tone = "quiet",
  className,
  children,
}: {
  tone?: PillTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-[3px] text-xs font-semibold",
        TONE[tone] ?? TONE.quiet,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function TintPill({
  className,
  children,
}: {
  tint: TintKey;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "text-text inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-[3px] text-xs font-semibold",
        "bg-surface-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}
