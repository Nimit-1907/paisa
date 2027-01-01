"use client";

import * as React from "react";

import type { BillForm } from "@/components/groups/bill-form";
import { PersonChoices } from "@/components/groups/person-choices";
import {
  type MemberChoice,
  type Posting,
  who,
} from "@/components/groups/types";
import { ChevronRight } from "@/components/icons";
import { useCurrency } from "@/components/profile-provider";
import { AccountSelect } from "@/components/shared/account-select";
import { AmountInput } from "@/components/shared/amount-input";
import { CategoryGrid } from "@/components/shared/entry-pickers";
import { Initials } from "@/components/shared/initials";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Stepper } from "@/components/shared/stepper";
import { Button } from "@/components/ui/button";
import { fromMinor } from "@/lib/money";
import { MOST_PARTS } from "@/lib/schemas/groups";
import type { SplitMode } from "@/lib/split";

/*
 * What the buttons on the bill screen open. Each changes the bill as it is
 * tapped, so closing one any way at all keeps what was chosen.
 */

type PanelProps = { open: boolean; onOpenChange: (open: boolean) => void };

function DoneBar({
  onDone,
  children,
}: {
  onDone: () => void;
  children?: React.ReactNode;
}) {
  return (
    <SheetFooter className="items-center">
      {children}
      <Button size="main" className="flex-1" onClick={onDone}>
        Done
      </Button>
    </SheetFooter>
  );
}

/** Who paid: one of them, so a tap answers it. */
export function PayerPanel({
  open,
  onOpenChange,
  members,
  value,
  onChange,
}: PanelProps & {
  members: MemberChoice[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Who paid">
      <SheetBody className="pb-4">
        <PersonChoices
          label="Who paid"
          members={members}
          on={new Set([value])}
          onTap={(id) => {
            onChange(id);
            onOpenChange(false);
          }}
        />
      </SheetBody>
    </ResponsiveSheet>
  );
}

/** Everyone at once, for a group too big for the bill screen itself. */
export function PeoplePanel({
  open,
  onOpenChange,
  members,
  on,
  onChange,
  detail,
}: PanelProps & {
  members: MemberChoice[];
  on: string[];
  onChange: (on: string[]) => void;
  detail: (member: MemberChoice) => string;
}) {
  const everyone = on.length === members.length;
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Who was it for"
      description={`${on.length} of ${members.length} people`}
    >
      <SheetBody>
        <PersonChoices
          label="Who it was for"
          members={members}
          on={new Set(on)}
          onTap={(id) => onChange(toggled(on, id))}
          detail={detail}
          faces={false}
        />
      </SheetBody>
      <DoneBar onDone={() => onOpenChange(false)}>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          onClick={() =>
            onChange(everyone ? [] : members.map((member) => member.id))
          }
        >
          {everyone ? "Clear" : "Everyone"}
        </Button>
      </DoneBar>
    </ResponsiveSheet>
  );
}

/** In, or out again. */
export function toggled(on: string[], id: string): string[] {
  return on.includes(id) ? on.filter((each) => each !== id) : [...on, id];
}

const MODES: { value: SplitMode; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "amounts", label: "Amount" },
  { value: "parts", label: "Shares" },
];

const MODE_WORDS: Record<SplitMode, string> = {
  equal: "Everyone in it pays the same",
  amounts: "Fill in only who differs",
  parts: "Two shares pay twice as much as one",
};

/** How it is divided, and what that comes to for each of them. */
export function SplitPanel({
  open,
  onOpenChange,
  members,
  form,
  onChange,
  onPeople,
  shares,
  say,
  line,
  wrong,
}: PanelProps & {
  members: MemberChoice[];
  form: BillForm;
  onChange: (next: Partial<BillForm>) => void;
  /** To who it is for. Left out where they are on the screen under this. */
  onPeople?: () => void;
  shares: ReadonlyMap<string, bigint>;
  say: (minor: bigint) => string;
  /** Whether it adds up, in words. */
  line: string;
  wrong: boolean;
}) {
  const { decimals } = useCurrency();
  const inIt = members.filter((member) => form.on.includes(member.id));
  const out = members.length - inIt.length;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="How to split it"
      description={MODE_WORDS[form.mode]}
    >
      <SheetBody>
        <SegmentedControl
          label="Split"
          value={form.mode}
          onChange={(mode) => onChange({ mode })}
          options={MODES}
        />
        <ul className="divide-hairline divide-y">
          {inIt.map((member) => {
            const { id } = member;
            const share = shares.get(id) ?? 0n;
            return (
              <li key={id} className="flex min-h-15 items-center gap-3 py-1">
                <Initials name={member.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {who(member)}
                  </span>
                  {form.mode === "parts" ? (
                    <span className="text-text-secondary block text-sm tabular-nums">
                      {say(share)}
                    </span>
                  ) : null}
                </span>
                {form.mode === "equal" ? (
                  <span className="font-semibold tabular-nums">
                    {say(share)}
                  </span>
                ) : form.mode === "amounts" ? (
                  <AmountInput
                    className="w-32"
                    aria-label={`${who(member)}, amount`}
                    value={form.typed[id] ?? ""}
                    onChange={(next) => {
                      const typed = { ...form.typed };
                      // Cleared, they share the rest again.
                      if (next === "") delete typed[id];
                      else typed[id] = next;
                      onChange({ typed });
                    }}
                    placeholder={fromMinor(share, decimals)}
                  />
                ) : (
                  <Stepper
                    className="w-36"
                    label={`${who(member)}, shares`}
                    value={form.parts[id] ?? "1"}
                    max={MOST_PARTS}
                    onChange={(next) =>
                      onChange({ parts: { ...form.parts, [id]: next } })
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
        {onPeople ? (
          <button
            type="button"
            onClick={onPeople}
            className="border-hairline flex min-h-14 w-full items-center gap-3 border-t text-left"
          >
            <span className="min-w-0 flex-1 font-semibold">
              {out > 0 ? `${out} not in this one` : "Everyone is in this one"}
            </span>
            <ChevronRight
              className="text-text-secondary size-4 shrink-0"
              aria-hidden="true"
            />
          </button>
        ) : null}
      </SheetBody>
      <DoneBar onDone={() => onOpenChange(false)}>
        <p
          role="status"
          className={
            wrong
              ? "text-expense min-w-0 flex-1 text-sm font-semibold"
              : "text-text-secondary min-w-0 flex-1 text-sm"
          }
        >
          {line}
        </p>
      </DoneBar>
    </ResponsiveSheet>
  );
}

/** Where your part of it goes in your own records. */
export function RecordsPanel({
  open,
  onOpenChange,
  posting,
  form,
  onChange,
  spent,
  lent,
  say,
}: PanelProps & {
  posting: Posting;
  form: BillForm;
  onChange: (next: Partial<BillForm>) => void;
  /** Your share. */
  spent: bigint;
  /** What you paid for the others. */
  lent: bigint;
  say: (minor: bigint) => string;
}) {
  const words = !form.accountId
    ? "Only the group will see this bill"
    : spent > 0n && lent > 0n
      ? `Your ${say(spent)} is spending, the other ${say(lent)} is money lent`
      : spent > 0n
        ? `All ${say(spent)} is your spending`
        : lent > 0n
          ? `All ${say(lent)} is money lent`
          : "Your share is spending, the rest is money lent";
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="In your records"
      description={words}
    >
      <SheetBody>
        <AccountSelect
          id="bill-account"
          label="Paid from"
          accounts={posting.accounts}
          value={form.accountId}
          onChange={(accountId) => onChange({ accountId })}
          none="Leave out of my records"
        />
        {form.accountId ? (
          <CategoryGrid
            categories={posting.categories}
            value={form.categoryId}
            onChange={(categoryId) => onChange({ categoryId })}
            fold={false}
          />
        ) : null}
      </SheetBody>
      <DoneBar onDone={() => onOpenChange(false)} />
    </ResponsiveSheet>
  );
}
