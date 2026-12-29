import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * The line over a card: what the group is, an optional count beside it, and
 * at most one action on the right. Sentence case, like everything else.
 */
export function SectionHeader({
  title,
  count,
  description,
  action,
  trailing,
  className,
}: {
  title: React.ReactNode;
  /** Beside the title when there is more than one thing: 3, or "3 bills". */
  count?: number | string;
  description?: string;
  /** A "See all" style link. */
  action?: { href: string; label: string };
  /** Anything else on the right: a day total, a toggle. */
  trailing?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-11 items-center justify-between gap-3 px-1",
        description && "pt-1.5 pb-2",
        className,
      )}
    >
      <div className="min-w-0">
        <h2
          className={cn(
            "text-text flex items-baseline gap-1.5 font-semibold",
            "text-xl tracking-[-0.01em]",
          )}
        >
          {title}
          {count !== undefined ? (
            <span className="text-text-secondary text-sm font-medium">
              {count}
            </span>
          ) : null}
        </h2>
        {description ? (
          <p className="text-text-secondary text-sm">{description}</p>
        ) : null}
      </div>

      {action ? (
        <Link
          href={action.href}
          className="text-accent rounded-control flex min-h-11 shrink-0 items-center text-sm font-semibold"
        >
          {action.label}
        </Link>
      ) : (
        trailing
      )}
    </div>
  );
}
