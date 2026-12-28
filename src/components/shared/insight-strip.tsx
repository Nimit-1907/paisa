import { Sparkles } from "@/components/icons";

import { cn } from "@/lib/utils";

/**
 * One sentence about what the numbers mean.
 *
 * On the soft accent, which says "this is a remark, not data", so nobody
 * reads it as another total.
 *
 * Deliberately one line and no action. An insight that opens something is a
 * recommendation, and a recommendation about somebody's spending is a
 * different product.
 */
export function InsightStrip({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  if (!children) return null;

  return (
    <p
      className={cn(
        "bg-accent-soft text-accent flex items-start gap-2 rounded-[14px] px-3 py-2.5 text-sm font-medium",
        className,
      )}
    >
      <Sparkles className="mt-[2px] size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
