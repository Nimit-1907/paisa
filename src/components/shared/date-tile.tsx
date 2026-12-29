import { cn } from "@/lib/utils";
import { dateFormat } from "@/lib/date-format";

/** "Nov", three letters, in the user's locale rather than in English. */
function monthAbbrev(day: string): string {
  return dateFormat({
    timeZone: "UTC",
    month: "short",
  }).format(new Date(`${day}T00:00:00Z`));
}

/**
 * A date as a tile, where every other list puts a category.
 *
 * Recurring is the one screen where *when* is the identity. Twelve rules
 * wearing twelve category tiles is a list you have to read in full to find
 * the one due on the 3rd; a column of day numbers can be scanned. The name
 * beside it still says which rule it is.
 *
 * On the soft accent, because it is the thing that is about to happen.
 */
export function DateTile({
  day,
  dimmed = false,
  size = "md",
  className,
}: {
  /** `yyyy-mm-dd`, or null for a rule with nothing left to run. */
  day: string | null;
  /** Paused and finished rules sit back a little. */
  dimmed?: boolean;
  size?: "md" | "lg";
  className?: string;
}) {
  const box = size === "lg" ? "size-11" : "size-10";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "rounded-control text-text bg-surface-muted flex shrink-0 flex-col items-center justify-center leading-none",
        box,
        dimmed && "opacity-50",
        className,
      )}
    >
      {day ? (
        <>
          <span className="text-sm leading-none font-semibold">
            {Number(day.slice(8, 10))}
          </span>
          <span className="mt-0.5 text-xs leading-none font-medium">
            {monthAbbrev(day)}
          </span>
        </>
      ) : (
        // Set like the month abbreviation rather than like the day number:
        // the word has to live in a 40px square.
        <span className="text-text-secondary text-xs font-medium">None</span>
      )}
    </span>
  );
}
