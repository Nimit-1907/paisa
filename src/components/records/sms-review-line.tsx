import Link from "next/link";

import { ChevronRight, MessageSquare } from "@/components/icons";

/**
 * On Activity, while bank SMS wait for review: how many, and the way to
 * them. Gone when there are none.
 */
export function SmsReviewLine({ count }: { count: number }) {
  return (
    <Link
      href="/review"
      className="bg-accent-soft text-text hoverable:opacity-90 rounded-card flex min-h-16 items-center gap-3 px-4 py-3"
    >
      <MessageSquare
        className="text-accent size-5 shrink-0"
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-extrabold">
          {count === 1 ? "1 payment to review" : `${count} payments to review`}
        </span>
        <span className="text-text-secondary block text-sm">
          From your bank SMS. Check and add them.
        </span>
      </span>
      <ChevronRight
        className="text-accent size-4 shrink-0"
        aria-hidden="true"
      />
    </Link>
  );
}
