"use client";

import type { Icon } from "@/components/icons";
import { Card } from "@/components/shared/surface";
import { cn } from "@/lib/utils";

export type RowOfActions = {
  label: string;
  icon: Icon;
  onAction: () => void;
  disabled?: boolean;
  tone?: "default" | "destructive";
};

/**
 * What can be done to the thing this page is about, on one line: an icon
 * with its word under it, all the same width. Two to four of them.
 */
export function ActionRow({
  label,
  actions,
}: {
  /** Names the group for a screen reader. */
  label: string;
  actions: RowOfActions[];
}) {
  return (
    <Card
      role="group"
      aria-label={label}
      className="grid auto-cols-fr grid-flow-col gap-1 p-1.5"
    >
      {actions.map((action) => (
        <button
          key={action.label}
          type="button"
          onClick={action.onAction}
          disabled={action.disabled}
          className={cn(
            "hoverable:bg-surface active:bg-surface rounded-control flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-sm font-semibold transition-colors disabled:opacity-50",
            action.tone === "destructive" ? "text-expense" : "text-text",
          )}
        >
          <action.icon className="size-5" aria-hidden="true" />
          {action.label}
        </button>
      ))}
    </Card>
  );
}
