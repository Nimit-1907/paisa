"use client";

import * as React from "react";

import { Plus } from "@/components/icons";

import { HeaderAdd } from "@/components/layout/header-add";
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
  inHeader = false,
}: {
  goals: InvestmentGoal[];
  today: string;
  /** Start the new investment in this goal. */
  goalId?: string | null;
  /** In the screen's header: a plus on a phone. */
  inHeader?: boolean;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      {inHeader ? (
        <HeaderAdd label="New investment" onClick={() => setOpen(true)} />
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
