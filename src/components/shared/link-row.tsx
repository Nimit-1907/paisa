import Link from "next/link";

import { ChevronRight, type Icon } from "@/components/icons";

/**
 * A row that goes to a screen: its icon, its name, one quiet line and a
 * chevron. For a list of places. A row about money is a `ListRow`.
 */
export function LinkRow({
  href,
  icon: RowIcon,
  title,
  detail,
}: {
  href: string;
  icon: Icon;
  title: string;
  /** Wraps rather than cuts: it is what says where the row goes. */
  detail?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="hoverable:bg-surface flex min-h-16 items-center gap-3 py-2.5 transition-colors"
    >
      <span className="bg-surface-muted text-text rounded-control flex size-10 shrink-0 items-center justify-center">
        <RowIcon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {detail ? (
          <span className="text-text-secondary block text-sm">{detail}</span>
        ) : null}
      </span>
      <ChevronRight
        className="text-text-secondary size-4 shrink-0"
        aria-hidden="true"
      />
    </Link>
  );
}
