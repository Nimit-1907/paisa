"use client";

import * as React from "react";

import type { AccountOption } from "@/components/shared/entry-pickers";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { TilePicker } from "@/components/shared/tile-picker";
import { Button } from "@/components/ui/button";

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
      <SheetFooter>
        <Button
          variant="outline"
          size="touch"
          className="flex-1"
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button
          size="touch"
          className="flex-1"
          disabled={!accountId || pending}
          onClick={() => accountId && onMove(accountId)}
        >
          {chosen ? `Move to ${chosen.name}` : "Move"}
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
