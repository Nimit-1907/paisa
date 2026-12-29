"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "@/components/icons";
import { toast } from "@/lib/toast";

import { adjustAccountBalance } from "@/actions/accounts";
import type { AccountView } from "@/components/accounts/types";
import { useFormatMoney } from "@/components/profile-provider";
import { AmountInput } from "@/components/shared/amount-input";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/**
 * Makes an account match the bank.
 *
 * Type what the bank shows; the difference is logged as one "Balance
 * adjustment" record, dated now. The opening balance is left alone: editing
 * it was the only way before, and it quietly moved every balance in the
 * account's history.
 */
export function AdjustBalanceSheet({
  open,
  onOpenChange,
  account,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: AccountView;
}) {
  const router = useRouter();
  const formatMoney = useFormatMoney();
  const [target, setTarget] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // A bank shows what a card or a loan owes as a positive figure; Paisa
  // keeps it below zero. So for those the field asks for what is owed and
  // the sign is added here, as the account form does for a loan.
  const owes = account.type === "card" || account.type === "loan";
  const balance = BigInt(account.balance);
  // A card can be in credit after a refund or an overpayment.
  const [inCredit, setInCredit] = React.useState(balance > 0n);

  React.useEffect(() => {
    if (!open) return;
    setTarget("");
    setError(null);
    setInCredit(BigInt(account.balance) > 0n);
  }, [open, account.balance]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const typed = target.trim().replace(/^-/, "");
      const result = await adjustAccountBalance({
        id: account.id,
        target: owes ? (inCredit ? typed : `-${typed}`) : target,
      });
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      const difference = BigInt(result.data.difference);
      toast.success(
        difference === 0n
          ? `${account.name} already matches`
          : `${account.name} adjusted by ${formatMoney(difference, {
              signDisplay: "always",
            })}`,
      );
      onOpenChange(false);
      router.refresh();
    } catch {
      const message = "Could not adjust the balance. Check your connection.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Adjust balance"
      description={`Paisa shows ${
        !owes
          ? formatMoney(balance)
          : balance > 0n
            ? `${formatMoney(balance)} in credit`
            : balance < 0n
              ? `${formatMoney(-balance)} owed`
              : "nothing owed"
      }. The difference is logged as one record.`}
    >
      <SheetBody>
        <FormRow
          id="adjust-target"
          label={
            owes
              ? inCredit
                ? "Amount in credit"
                : "Amount owed"
              : "What the bank shows"
          }
          required
          error={error ?? undefined}
        >
          {(props) => (
            <AmountInput
              {...props}
              value={target}
              onChange={setTarget}
              // An overdrawn account can be below zero; what a card or a loan
              // owes is typed as a positive amount.
              allowNegative={!owes}
              placeholder="0"
            />
          )}
        </FormRow>

        {owes ? (
          <div className="flex items-center justify-between gap-3 rounded-control border px-3 py-2.5">
            <div className="min-w-0">
              <Label htmlFor="adjust-in-credit">In credit</Label>
              <p className="text-text-secondary mt-0.5 text-sm">
                On when the bank owes you, after a refund or an overpayment.
              </p>
            </div>
            <Switch
              id="adjust-in-credit"
              checked={inCredit}
              onCheckedChange={setInCredit}
            />
          </div>
        ) : null}
      </SheetBody>

      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          onClick={() => onOpenChange(false)}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button
          size="main"
          className="flex-1"
          disabled={saving || target.trim() === ""}
          onClick={() => void save()}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-4" aria-hidden="true" />
          )}
          Adjust
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
