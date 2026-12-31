"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";

import { addBill, editBill } from "@/actions/groups";
import {
  type MemberChoice,
  type Posting,
  who,
} from "@/components/groups/types";
import { useOneSave } from "@/components/groups/use-one-save";
import { useCurrency, useFormatMoney } from "@/components/profile-provider";
import { AccountSelect } from "@/components/shared/account-select";
import { AmountInput } from "@/components/shared/amount-input";
import { DatePicker } from "@/components/shared/date-picker";
import { CategoryPicker } from "@/components/shared/picker-button";
import {
  ResponsiveSheet,
  SheetBody,
  SheetActions,
} from "@/components/shared/responsive-sheet";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { FormError } from "@/components/ui/form-error";
import { fromMinor, tryToMinor } from "@/lib/money";
import type { GroupBill } from "@/lib/queries/groups";
import { equalShares, splitOrder } from "@/lib/split";

/**
 * A bill: what, how much, who paid, and how it splits. Equal between the
 * people ticked, or an amount each.
 *
 * When you paid it and the group is in your currency, it can go in your own
 * records too: your share as an expense in a category, the rest as money
 * lent from the account, so your spending and your balance both stay right.
 *
 * With `editing`, it is that bill again, filled in, and saving changes it:
 * what it put in your records before is taken back and posted as it now is.
 */
export function BillSheet({
  open,
  onOpenChange,
  groupId,
  members,
  today,
  posting,
  editing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  members: MemberChoice[];
  today: string;
  posting: Posting;
  /** A bill you may change. */
  editing?: GroupBill | null;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const format = useFormatMoney();
  const me = members.find((member) => member.isMe);

  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [spentOn, setSpentOn] = React.useState(today);
  const [paidBy, setPaidBy] = React.useState(me?.id ?? "");
  const [split, setSplit] = React.useState<"equal" | "exact">("equal");
  const [ticked, setTicked] = React.useState<Set<string>>(new Set());
  const [exact, setExact] = React.useState<Record<string, string>>({});
  const [accountId, setAccountId] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<{
    message: string;
    field?: string;
  } | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      const text = (minor: string) =>
        plain(fromMinor(BigInt(minor), currency.decimals));
      setAmount(text(editing.amount));
      setNote(editing.note);
      setSpentOn(editing.spentOn);
      setPaidBy(editing.paidBy);
      setSplit(editing.split);
      setTicked(new Set(editing.shares.map((share) => share.memberId)));
      setExact(
        Object.fromEntries(
          editing.shares.map((share) => [share.memberId, text(share.amount)]),
        ),
      );
      setAccountId(posting.allowed ? (editing.posted?.accountId ?? "") : "");
      setCategoryId(editing.posted?.categoryId ?? "");
      return;
    }
    setAmount("");
    setNote("");
    setSpentOn(today);
    setPaidBy(me?.id ?? "");
    setSplit("equal");
    setTicked(new Set(members.map((member) => member.id)));
    setExact({});
    setAccountId(posting.allowed ? (posting.accounts[0]?.id ?? "") : "");
    setCategoryId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { saveId, anyway, question, footError } = useOneSave({
    open,
    error,
    setError,
    about: [amount, spentOn, note, paidBy],
  });

  const total = tryToMinor(amount || "0", currency.decimals) ?? 0n;
  const sharing = members.filter((member) => ticked.has(member.id));
  const equal = equalShares(total, sharing.length);
  const order = splitOrder(
    sharing.map((member) => member.id),
    total,
    spentOn,
  );
  const equalOf = new Map(order.map((id, index) => [id, equal[index]]));
  const exactSum = members.reduce(
    (sum, member) =>
      sum + (tryToMinor(exact[member.id] || "0", currency.decimals) ?? 0n),
    0n,
  );
  const left = total - exactSum;

  const iPaid = paidBy === me?.id;
  // What a bill put in somebody's records belongs to whoever added it.
  const canPost = posting.allowed && (!editing || editing.mine);
  const posts = iPaid && canPost && accountId !== "";
  const myShare =
    split === "equal"
      ? (equalOf.get(me?.id ?? "") ?? 0n)
      : (tryToMinor(exact[me?.id ?? ""] || "0", currency.decimals) ?? 0n);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const bill = {
        groupId,
        note,
        amount,
        spentOn,
        paidBy,
        split,
        shares:
          split === "equal"
            ? order.map((id) => ({ memberId: id }))
            : members.map((member) => ({
                memberId: member.id,
                amount: exact[member.id] || "0",
              })),
        accountId: posts ? accountId : undefined,
        categoryId: posts && myShare > 0n ? categoryId : undefined,
      };
      const result = editing
        ? await editBill({
            ...bill,
            billId: editing.id,
            version: editing.version,
          })
        : await addBill({ ...bill, saveId: saveId(bill), anyway });
      if (!result.ok) {
        if (result.field === "stale") {
          // Theirs is the bill now: show it rather than write over it.
          toast.error(result.error);
          onOpenChange(false);
          router.refresh();
          return;
        }
        setError({ message: result.error, field: result.field });
        // The question is by the button; a toast would only say it twice.
        if (result.field !== "duplicate") toast.error(result.error);
        return;
      }
      toast.success(
        editing ? `${note.trim()} changed` : `${note.trim()} added`,
      );
      onOpenChange(false);
      router.refresh();
    } catch {
      const message = "Could not save the bill. Check your connection.";
      setError({ message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const splitOk = split === "equal" ? sharing.length > 0 : left === 0n;
  const canSave =
    total > 0n &&
    note.trim() !== "" &&
    paidBy !== "" &&
    splitOk &&
    (!posts || myShare === 0n || categoryId !== "");

  const fieldError = (field: string) =>
    error?.field === field ? error.message : undefined;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Change the bill" : "Add a bill"}
      description="Who paid, and who it was for"
    >
      <SheetBody>
        <FormRow
          id="bill-amount"
          label="Amount"
          required
          error={fieldError("amount")}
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

        <FormRow
          id="bill-note"
          label="What for"
          required
          error={fieldError("note")}
        >
          {(props) => (
            <Input
              {...props}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Dinner, cab, groceries…"
              autoComplete="off"
              maxLength={80}
            />
          )}
        </FormRow>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="bill-paid-by">Paid by</Label>
            <Select value={paidBy} onValueChange={setPaidBy}>
              <SelectTrigger id="bill-paid-by">
                {who(members.find((member) => member.id === paidBy))}
              </SelectTrigger>
              <SelectContent>
                {members.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {who(member)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DatePicker
            id="bill-on"
            label="When"
            required
            value={spentOn}
            onChange={setSpentOn}
            max={today}
          />
        </div>

        <SegmentedControl
          label="Split"
          value={split}
          onChange={setSplit}
          options={[
            { value: "equal", label: "Equally" },
            { value: "exact", label: "By amount" },
          ]}
        />

        <fieldset className="space-y-1">
          <legend className="sr-only">
            {split === "equal" ? "Who shares it" : "Each person's amount"}
          </legend>
          {members.map((member) =>
            split === "equal" ? (
              <label
                key={member.id}
                className="hoverable:bg-surface-muted rounded-control flex min-h-11 cursor-pointer items-center gap-3 px-1"
              >
                <input
                  type="checkbox"
                  checked={ticked.has(member.id)}
                  onChange={(event) => {
                    const next = new Set(ticked);
                    if (event.target.checked) next.add(member.id);
                    else next.delete(member.id);
                    setTicked(next);
                  }}
                  className="accent-accent size-5 shrink-0"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {who(member)}
                </span>
                <span className="text-text-secondary text-sm tabular-nums">
                  {ticked.has(member.id)
                    ? format(equalOf.get(member.id) ?? 0n)
                    : "Not in it"}
                </span>
              </label>
            ) : (
              <div
                key={member.id}
                className="flex min-h-11 items-center gap-3 px-1"
              >
                <label
                  htmlFor={`share-${member.id}`}
                  className="min-w-0 flex-1 truncate text-sm font-semibold"
                >
                  {who(member)}
                </label>
                <AmountInput
                  id={`share-${member.id}`}
                  className="w-36"
                  value={exact[member.id] ?? ""}
                  onChange={(next) =>
                    setExact((current) => ({ ...current, [member.id]: next }))
                  }
                  placeholder="0"
                />
              </div>
            ),
          )}
          {split === "exact" && total > 0n ? (
            <p
              className={
                left === 0n
                  ? "text-text-secondary px-1 text-sm"
                  : "text-expense px-1 text-sm"
              }
              role={left === 0n ? undefined : "status"}
            >
              {left === 0n
                ? "Adds up to the bill."
                : left > 0n
                  ? `${format(left)} still to share out.`
                  : `${format(-left)} more than the bill.`}
            </p>
          ) : null}
          <FormError className="px-1">{fieldError("shares")}</FormError>
        </fieldset>

        {iPaid && canPost ? (
          <div className="space-y-3">
            <AccountSelect
              id="bill-account"
              label="In my records, paid from"
              accounts={posting.accounts}
              value={accountId}
              onChange={setAccountId}
              none="Leave out of my records"
            />
            {posts && myShare > 0n ? (
              <CategoryPicker
                id="bill-category"
                categories={posting.categories}
                value={categoryId}
                onChange={setCategoryId}
                invalid={error?.field === "categoryId"}
              />
            ) : null}
            {posts && total > 0n ? (
              <p className="text-text-secondary text-sm">
                {myShare > 0n
                  ? `Your share, ${format(myShare)}, goes in as spending. `
                  : ""}
                {total - myShare > 0n
                  ? `The other ${format(total - myShare)} is money lent until it is paid back.`
                  : ""}
              </p>
            ) : null}
          </div>
        ) : iPaid && !posting.allowed ? (
          <p className="text-text-secondary text-sm">
            This group is in {currency.code}, so its bills stay out of your own
            records.
          </p>
        ) : null}

        <div ref={question}>
          <FormError>{footError}</FormError>
        </div>
      </SheetBody>

      <SheetActions
        onCancel={() => onOpenChange(false)}
        onConfirm={() => void save()}
        saving={saving}
        disabled={!canSave}
      >
        {editing ? "Save changes" : anyway ? "Add anyway" : "Add bill"}
      </SheetActions>
    </ResponsiveSheet>
  );
}

/** "1250.00" as "1250": the field shows what was typed, not padding. */
function plain(text: string): string {
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}
