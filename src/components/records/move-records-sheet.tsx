"use client";

import * as React from "react";

import type { AccountOption } from "@/components/shared/entry-pickers";
import {
  ResponsiveSheet,
  SheetBody,
  SheetActions,
} from "@/components/shared/responsive-sheet";
import { TilePicker } from "@/components/shared/tile-picker";

/** "Move to an account" for the records picked on Records. */
export function MoveRecordsSheet({
  open,
  onOpenChange,
  count,
  accounts,
  pending,
  onMove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** How many records are picked. */
  count: number;
  accounts: AccountOption[];
  pending: boolean;
  onMove: (accountId: string) => void;
}) {
  const [accountId, setAccountId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) setAccountId(null);
  }, [open]);

  const chosen = accounts.find((account) => account.id === accountId);

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Move to an account"
      description={`${count === 1 ? "1 record" : `${count} records`}. A transfer moves the account it comes from.`}
    >
      <SheetBody>
        <TilePicker
          label="Account"
          value={accountId}
          onChange={setAccountId}
          options={accounts.map((account) => ({
            id: account.id,
            name: account.name,
            icon: account.icon,
            tint: account.tint,
          }))}
        />
      </SheetBody>
      <SheetActions
        onCancel={() => onOpenChange(false)}
        onConfirm={() => accountId && onMove(accountId)}
        saving={pending}
        disabled={!accountId}
      >
        {chosen ? `Move to ${chosen.name}` : "Move"}
      </SheetActions>
    </ResponsiveSheet>
  );
}
