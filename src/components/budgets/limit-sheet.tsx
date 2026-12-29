"use client";

import * as React from "react";

import { Loader2 } from "@/components/icons";
import { useCurrency } from "@/components/profile-provider";
import { AmountDisplay } from "@/components/records/amount-field";
import { AmountKeypad } from "@/components/shared/amount-keypad";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { formatWith, tryToMinor } from "@/lib/money";
import { toast } from "@/lib/toast";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Runs a save and says how it went. A lost connection never leaves the
 * sheet on its spinner.
 */
export function useSave() {
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function run(work: () => Promise<Result>): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      const result = await work();
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
      }
      return result.ok;
    } catch (thrown) {
      console.error("[budgets]", thrown);
      const message = "Could not save. Check your connection and try again.";
      setError(message);
      toast.error(message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  // Two of these at once would leave an Undo that takes back the wrong step.
  const last = React.useRef<string | number | undefined>(undefined);
  function tell(message: string, undo?: () => void) {
    if (last.current !== undefined) toast.dismiss(last.current);
    last.current = toast.success(
      message,
      undo ? { action: { label: "Undo", onClick: undo } } : undefined,
    );
  }
  return { saving, error, setError, run, tell };
}

/**
 * One amount and its number keys: a category's budget, or the month's
 * limit. What else there is to choose goes above the amount or under it.
 */
export function LimitSheet({
  open,
  onOpenChange,
  title,
  description,
  above,
  children,
  amount,
  prefilled,
  onAmount,
  missing = null,
  saving,
  error,
  onSave,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  above?: React.ReactNode;
  children?: React.ReactNode;
  /** Decimal text, as typed. */
  amount: string;
  /** The amount was filled in: the next key starts over. */
  prefilled: boolean;
  onAmount: (next: string) => void;
  /** What is still to be chosen besides the amount: "Choose a category". */
  missing?: string | null;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  /** Null when there is nothing to remove. */
  onRemove: (() => void) | null;
}) {
  const currency = useCurrency();
  const minor = tryToMinor(amount || "0", currency.decimals) ?? 0n;
  const ready = minor > 0n && missing === null;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      className="[&_[data-slot=drawer-header]]:pb-1"
    >
      <SheetBody fill className="space-y-1.5 pt-1.5 pb-1.5">
        {above}
        <AmountDisplay
          value={amount}
          onChange={onAmount}
          tone="neutral"
          keypad="none"
          focusOnOpen
          replaceNext={prefilled}
          invalid={error !== null}
          error={error ?? undefined}
          onEnter={() => {
            if (ready && !saving) onSave();
          }}
        />
        {children}
        <AmountKeypad
          value={amount}
          onChange={onAmount}
          decimals={currency.decimals}
          replace={prefilled}
        />
      </SheetBody>
      <SheetFooter>
        {onRemove ? (
          <Button
            variant="destructive"
            size="main"
            disabled={saving}
            onClick={onRemove}
          >
            Remove
          </Button>
        ) : null}
        <Button
          size="main"
          className="flex-1"
          disabled={saving || !ready}
          onClick={onSave}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          {minor <= 0n
            ? "Enter an amount"
            : (missing ??
              `Save ${formatWith(currency, minor, { signDisplay: "never", whole: true })}`)}
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
