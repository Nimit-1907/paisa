import Link from "next/link";

import { AlarmClock, ChevronRight } from "@/components/icons";

import { Amount } from "@/components/shared/amount";
import { type DueSoon, dueText } from "@/lib/due-soon";

/**
 * One quiet line under the month card when bills are due in the next few
 * days: "2 bills due by Wed · ₹22,799 ›".
 *
 * Not a card with Pay and Skip on each row: that lived here once and was
 * taken out, because paying a rule early belongs on Recurring. This only
 * says what is coming and leads there.
 */
export function DueLine({ soon, today }: { soon: DueSoon; today: string }) {
  return (
    <Link
      href="/recurring"
      className="text-text hoverable:bg-surface-muted rounded-control -mx-1 flex min-h-11 items-center gap-2 px-1 text-sm"
    >
      <AlarmClock className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">
        {dueText(soon, today)} ·{" "}
        <span className="font-semibold">
          <Amount value={BigInt(soon.total)} whole />
        </span>
      </span>
      <ChevronRight
        className="text-text-secondary size-4 shrink-0"
        aria-hidden="true"
      />
    </Link>
  );
}
