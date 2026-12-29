import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * The line that starts a group.
 *
 * "Due soon", "Not budgeted", "Today", a label on the left, an optional
 * count beside it, and at most one action on the right. Sentence case, like
 * everything else: the labels were a mix of Title Case and sentence case
 * across six screens, and the inconsistency is more noticeable than either
 * choice.
 */
export function SectionHeader({
  title,
  count,
  description,
  action,
  trailing,
  large = false,
  className,
}: {
  title: string;
  /** Shown beside the title when there is more than one thing. */
  count?: number;
  description?: string;
  /** A "See all" style link. */
  action?: { href: string; label: string };
  /** Anything else on the right: a day total, a toggle. */
  trailing?: React.ReactNode;
  /** Home's sections: 20px, on a row of their own height. */
  large?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex justify-between gap-3",
        large ? "min-h-11 items-center" : "items-baseline",
        className,
      )}
    >
      <div className="min-w-0">
        {/* 14px/600, sentence case. Phase 14 removes labels
            everywhere, a row of small-caps headings reads as filing. */}
        <h2
          className={cn(
            "text-text flex items-baseline gap-1.5 font-semibold",
            large ? "text-xl tracking-[-0.01em]" : "text-base",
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
          <p className="text-text-secondary mt-0.5 text-sm">{description}</p>
        ) : null}
      </div>

      {action ? (
        <Link
          href={action.href}
          className="text-accent rounded-control -my-3 flex min-h-11 shrink-0 items-center text-sm font-semibold"
        >
          {action.label}
        </Link>
      ) : (
        trailing
      )}
    </div>
  );
}
