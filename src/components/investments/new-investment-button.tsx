"use client";

import * as React from "react";

import { Plus } from "@/components/icons";

import { HeadingButton } from "@/components/shared/heading-button";
import { Button } from "@/components/ui/button";
import type { InvestmentGoal } from "@/lib/investments";
import { lazySheet } from "@/components/shared/lazy-sheet";

const InvestmentSheet = lazySheet(() =>
  import("@/components/investments/investment-sheet").then(
    (file) => file.InvestmentSheet,
  ),
);

/** "New investment", with its sheet, wherever a screen needs one. */
export function NewInvestmentButton({
  goals,
  today,
  goalId = null,
  onHeading = false,
}: {
  goals: InvestmentGoal[];
  today: string;
  /** Start the new investment in this goal. */
  goalId?: string | null;
  /** On a section's heading: violet words. */
  onHeading?: boolean;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      {onHeading ? (
        <HeadingButton icon={Plus} onClick={() => setOpen(true)}>
          New investment
        </HeadingButton>
      ) : (
        <Button size="touch" onClick={() => setOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          New investment
        </Button>
      )}
      <InvestmentSheet
        open={open}
        onOpenChange={setOpen}
        investment={null}
        goals={goals}
        today={today}
        defaultGoalId={goalId}
      />
    </>
  );
}
