import { X } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { RollingAmount } from "@/components/shared/rolling-amount";
import { cn } from "@/lib/utils";

/**
 * A total that is also the button for it: the figure somebody looks at is
 * the one they want to look into.
 */
export function TotalChip({
  amount,
  label,
  on,
  clears = false,
  rolls = false,
  disabled,
  onPress,
}: {
  amount: bigint;
  label: string;
  on: boolean;
  /** Pressing it again turns it off, so it says so with a cross. */
  clears?: boolean;
  /** Count to a new figure rather than swap it. */
  rolls?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  // Seven figures do not fit a third of a phone.
  const compact = amount >= 100_000_000n;
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onPress}
      className={cn(
        "rounded-control relative min-h-[52px] py-1 pl-2 text-left leading-[1.25] transition-colors disabled:opacity-45 max-[340px]:pl-1.5",
        on && "bg-accent-soft text-accent",
      )}
    >
      <span className="amount-lead block text-base leading-6 font-semibold tracking-[-0.02em] whitespace-nowrap max-[340px]:text-sm max-[340px]:leading-6">
        {rolls ? (
          <RollingAmount value={amount.toString()} compact={compact} />
        ) : (
          <Amount value={amount} signDisplay="never" whole compact={compact} />
        )}
      </span>
      <span
        className={cn(
          "flex items-center gap-1 text-sm",
          !on && "text-text-secondary",
        )}
      >
        {label}
        {on && clears ? (
          <X
            className="size-3.5 shrink-0 max-[340px]:hidden"
            aria-hidden="true"
          />
        ) : null}
      </span>
    </button>
  );
}
