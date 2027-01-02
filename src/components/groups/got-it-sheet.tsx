"use client";

import * as React from "react";

import { type Posting, dayOf } from "@/components/groups/types";
import { useLast } from "@/components/groups/use-last";
import { useFormatMoney } from "@/components/profile-provider";
import { AccountSelect } from "@/components/shared/account-select";
import {
  ResponsiveSheet,
  SheetActions,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import type { GroupSettlement } from "@/lib/queries/groups";

/** A payment that arrived, and which of your accounts it came into. */
export function GotItSheet({
  open,
  payment,
  from,
  posting,
  saving,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  payment: GroupSettlement | null;
  /** Who paid it. */
  from: string;
  posting: Posting;
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (accountId: string | undefined) => void;
}) {
  const format = useFormatMoney();
  const [accountId, setAccountId] = React.useState("");
  const shown = useLast(payment);
  const name = useLast(payment ? from : null);

  React.useEffect(() => {
    if (payment) setAccountId("");
  }, [payment]);

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Got it"
      description={
        shown
          ? `${format(BigInt(shown.amount), { paise: "trim" })} from ${name} on ${dayOf(shown.settledOn)}`
          : undefined
      }
    >
      <SheetBody>
        <AccountSelect
          id="got-it-account"
          label="In my records, paid into"
          accounts={posting.accounts}
          value={accountId}
          onChange={setAccountId}
          none="Leave out of my records"
        />
        {accountId ? (
          <p className="text-text-secondary text-sm">
            It comes into the account as money paid back, not as income.
          </p>
        ) : null}
      </SheetBody>
      <SheetActions
        onCancel={() => onOpenChange(false)}
        onConfirm={() => onConfirm(accountId || undefined)}
        saving={saving}
      >
        Got it
      </SheetActions>
    </ResponsiveSheet>
  );
}
