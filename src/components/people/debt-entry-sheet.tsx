"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "@/components/icons";
import { toast } from "@/lib/toast";

import { recordDebt } from "@/actions/people";
import {
  type AccountChoice,
  AccountSelect,
} from "@/components/shared/account-select";
import { AmountInput } from "@/components/shared/amount-input";
import { DatePicker } from "@/components/shared/date-picker";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";

export type PersonOption = { id: string; name: string };
export type { AccountChoice };

/**
 * "I lent" or "I borrowed": who, how much, through which account, when, and
 * optionally by when it is to be settled.
 *
 * The person is typed or picked from the ones already here; a new name is a
 * new person. The account is where the money actually moved, so its balance
 * stays true.
 */
export function DebtEntrySheet({
  open,
  onOpenChange,
  people,
  accounts,
  today,
  preset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  people: PersonOption[];
  accounts: AccountChoice[];
  /** `yyyy-mm-dd` where the user is. */
  today: string;
  /** Who and which way, when opened from a person. */
  preset?: { personName: string; direction: "lent" | "borrowed" };
}) {
  const router = useRouter();
  const [direction, setDirection] = React.useState<"lent" | "borrowed">("lent");
  const [name, setName] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [accountId, setAccountId] = React.useState("");
  const [on, setOn] = React.useState(today);
  const [dueOn, setDueOn] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<{
    message: string;
    field?: string;
  } | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setDirection(preset?.direction ?? "lent");
    setName(preset?.personName ?? "");
    setAmount("");
    setAccountId(accounts[0]?.id ?? "");
    setOn(today);
    setDueOn("");
    setNote("");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const typed = name.trim().toLowerCase();
  const known = people.find(
    (person) => person.name.trim().toLowerCase() === typed,
  );
  const suggestions = typed
    ? people
        .filter(
          (person) =>
            person.name.toLowerCase().includes(typed) && person !== known,
        )
        .slice(0, 6)
    : people.slice(0, 6);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await recordDebt({
        direction,
        personId: known?.id,
        personName: known ? undefined : name,
        amount,
        accountId,
        on,
        dueOn,
        note,
      });
      if (!result.ok) {
        setError({ message: result.error, field: result.field });
        toast.error(result.error);
        return;
      }
      toast.success(
        direction === "lent"
          ? `Lent to ${known?.name ?? name.trim()}`
          : `Borrowed from ${known?.name ?? name.trim()}`,
      );
      onOpenChange(false);
      router.refresh();
    } catch {
      const message = "Could not save that. Check your connection.";
      setError({ message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const canSave =
    name.trim() !== "" && amount.trim() !== "" && accountId !== "" && on !== "";

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={direction === "lent" ? "Money you lent" : "Money you borrowed"}
      description="It moves through one of your accounts, so its balance stays right."
    >
      <SheetBody>
        <SegmentedControl
          label="Which way"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "lent", label: "I lent" },
            { value: "borrowed", label: "I borrowed" },
          ]}
        />

        <FormRow
          id="debt-person"
          label={direction === "lent" ? "To" : "From"}
          required
          error={error?.field === "personName" ? error.message : undefined}
        >
          {(props) => (
            <div className="space-y-2">
              <Input
                {...props}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="A name"
                autoComplete="off"
              />
              {suggestions.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => setName(person.name)}
                      className="bg-surface-muted text-text hoverable:bg-hairline flex h-11 items-center rounded-full px-3.5 text-sm font-semibold"
                    >
                      {person.name}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </FormRow>

        <FormRow
          id="debt-amount"
          label="Amount"
          required
          error={error?.field === "amount" ? error.message : undefined}
        >
          {(props) => (
            <AmountInput
              {...props}
              value={amount}
              onChange={setAmount}
              placeholder="0"
            />
          )}
        </FormRow>

        <AccountSelect
          id="debt-account"
          label={direction === "lent" ? "Paid from" : "Paid into"}
          accounts={accounts}
          value={accountId}
          onChange={setAccountId}
        />

        <div className="grid grid-cols-2 gap-3">
          <DatePicker
            id="debt-on"
            label="When"
            required
            value={on}
            onChange={(next) => {
              setOn(next);
              // A settle-by date before the loan itself means nothing.
              if (dueOn && next && dueOn < next) setDueOn("");
            }}
            max={today}
          />
          <DatePicker
            id="debt-due"
            label="Settle by"
            value={dueOn}
            onChange={setDueOn}
            min={on}
            clearable
            placeholder="No date"
          />
        </div>

        <FormRow id="debt-note" label="Note">
          {(props) => (
            <Input
              {...props}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Goa trip, concert tickets…"
            />
          )}
        </FormRow>

        {error && !error.field ? (
          <p role="alert" className="text-expense text-sm">
            {error.message}
          </p>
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
          disabled={saving || !canSave}
          onClick={() => void save()}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-4" aria-hidden="true" />
          )}
          {direction === "lent" ? "Save money lent" : "Save money borrowed"}
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
