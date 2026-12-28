"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";

export type AccountChoice = { id: string; name: string };

/** Radix Select will not take "" as an item's value. */
const NONE = "__none__";

/** Which account the money moved through: lending, settling, investing. */
export function AccountSelect({
  id,
  label,
  accounts,
  value,
  onChange,
  none,
}: {
  id: string;
  label: string;
  accounts: AccountChoice[];
  /** An account id, or "" for none when `none` is offered. */
  value: string;
  onChange: (next: string) => void;
  /** Offers "no account" under this label, as the value "". */
  none?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value || NONE}
        onValueChange={(next) => onChange(next === NONE ? "" : next)}
      >
        <SelectTrigger id={id}>
          {accounts.find((account) => account.id === value)?.name ??
            (none && !value ? none : "Choose an account")}
        </SelectTrigger>
        <SelectContent>
          {none ? <SelectItem value={NONE}>{none}</SelectItem> : null}
          {accounts.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {account.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
