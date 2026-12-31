import Link from "next/link";

import { ChevronRight, type Icon } from "@/components/icons";
import { CARD } from "@/components/shared/surface";
import { cn } from "@/lib/utils";

/** One line of fact under Home's card, that opens where it comes from. */
export function HomeLink({
  href,
  icon: RowIcon,
  warning = false,
  children,
}: {
  href: string;
  icon: Icon;
  /** The icon in the colour of a warning, beside the words that give it. */
  warning?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(CARD, "mt-2 flex min-h-14 items-center gap-3 px-4 py-2")}
    >
      <RowIcon
        className={cn("size-[22px] shrink-0", warning && "text-warning")}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 leading-snug">{children}</span>
      <ChevronRight
        className="text-text-secondary size-[18px] shrink-0"
        aria-hidden="true"
      />
    </Link>
  );
}
