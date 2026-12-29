"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { ThumbsDown, ThumbsUp } from "@/components/icons";
import { toast } from "@/lib/toast";

import { setWorthIt } from "@/actions/transactions";
import { cn } from "@/lib/utils";

/**
 * "Worth it?" on a spend: two buttons, Worth it and Regret.
 *
 * One tap sets it, the same one again takes it off. It saves at once, with
 * nothing to confirm: it is a feeling, not a figure, and changing it is as
 * cheap as setting it. The choice shows straight away and goes back if the
 * save fails.
 */
export function WorthItToggle({
  recordId,
  value,
  className,
}: {
  recordId: string;
  /** true, false (a regret), or null, not said. */
  value: boolean | null;
  className?: string;
}) {
  const router = useRouter();
  const [shown, setShown] = React.useState(value);
  const [, startTransition] = React.useTransition();

  // A different record, or the server's answer arriving.
  React.useEffect(() => setShown(value), [value, recordId]);

  function choose(next: boolean) {
    const target = shown === next ? null : next;
    const before = shown;
    setShown(target);

    startTransition(async () => {
      try {
        const result = await setWorthIt({ id: recordId, worthIt: target });
        if (!result.ok) {
          setShown(before);
          toast.error(result.error);
          return;
        }
        router.refresh();
      } catch (thrown) {
        console.error("[records]", thrown);
        setShown(before);
        toast.error("Could not save that. Check your connection.");
      }
    });
  }

  return (
    <div
      role="group"
      aria-label="Worth it?"
      className={cn("grid grid-cols-2 gap-2.5", className)}
    >
      <Choice
        pressed={shown === true}
        onClick={() => choose(true)}
        icon={<ThumbsUp className="size-[22px]" aria-hidden="true" />}
        label="Worth it"
      />
      <Choice
        pressed={shown === false}
        onClick={() => choose(false)}
        icon={<ThumbsDown className="size-[22px]" aria-hidden="true" />}
        label="Regret"
        bad
      />
    </div>
  );
}

function Choice({
  pressed,
  onClick,
  icon,
  label,
  bad = false,
}: {
  pressed: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  /** The one that means money badly spent. */
  bad?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "rounded-control pressable flex h-12 items-center justify-center gap-2 text-base font-semibold",
        pressed
          ? bad
            ? "bg-expense-soft text-expense"
            : "bg-accent-soft text-accent"
          : "bg-surface text-text hoverable:bg-surface-muted",
      )}
    >
      {icon}
      {label}
    </button>
  );
}
