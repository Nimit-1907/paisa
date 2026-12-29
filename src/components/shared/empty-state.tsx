import type { Icon } from "@/components/icons";

import { Card } from "@/components/shared/surface";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: Icon;
  title: string;
  description: string;
  /** Primary call to action, every empty state should offer the next step. */
  action?: React.ReactNode;
  className?: string;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center px-5 py-12 text-center",
        className,
      )}
    >
      {/* One mark for every empty state. Some screens had a drawing and
          some an icon, so two empty screens side by side looked like they
          came from different apps. */}
      <span className="bg-surface-muted text-text-secondary rounded-card mb-3.5 flex size-14 items-center justify-center">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-text-secondary mx-auto mt-1 max-w-[34ch] text-base">
        {description}
      </p>
      {action ? <div className="mt-[18px]">{action}</div> : null}
    </div>
  );
}

/** An empty group on a screen that has others: one line, in a card's place. */
export function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <Card as="div" className="text-text-secondary px-4 py-5 text-sm">
      {children}
    </Card>
  );
}
