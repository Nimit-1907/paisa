"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";

import { settleUp } from "@/actions/groups";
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
import { FormRow } from "@/components/ui/form-row";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { FormError } from "@/components/ui/form-error";
import { tryToMinor } from "@/lib/money";
import { owedBetween } from "@/lib/split";

export type SettlePreset = { from: string; to: string; amount: string };

/**
 * Money one person paid another to settle up.
 *
 * When it is your money and the group is in your currency it can go in your
 * records: money you got back comes into an account (it was lent, so it is
 * not income), and money you paid is spending, your share of what they paid.
 */
export function SettleSheet({
  open,
  onOpenChange,
  groupId,
  members,
  nets,
  today,
  posting,
  preset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  members: MemberChoice[];
  /** What the group owes each member; below zero, what they owe it. */
  nets: Map<string, bigint>;
  today: string;
  posting: Posting;
  preset?: SettlePreset;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const format = useFormatMoney();
  const me = members.find((member) => member.isMe);
  const others = members.filter((member) => !member.isMe);

  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [settledOn, setSettledOn] = React.useState(today);
  const [accountId, setAccountId] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<{
    message: string;
    field?: string;
  } | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setFrom(preset?.from ?? me?.id ?? "");
    setTo(preset?.to ?? others[0]?.id ?? "");
    setAmount(preset?.amount ?? "");
    setSettledOn(today);
    setAccountId("");
    setCategoryId("");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const mine = from === me?.id ? "paid" : to === me?.id ? "got" : null;
  const posts = mine !== null && posting.allowed && accountId !== "";

  const { saveId, anyway, question, footError } = useOneSave({
    open,
    error,
    setError,
    about: [amount, settledOn, from, to],
  });

  // More than is owed is allowed, an advance; it is said, not refused.
  const owed = owedBetween(nets.get(from) ?? 0n, nets.get(to) ?? 0n);
  const paying = tryToMinor(amount || "0", currency.decimals) ?? 0n;
  const over = from !== to && paying > owed ? paying - owed : 0n;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const payment = {
        groupId,
        fromMember: from,
        toMember: to,
        amount,
        settledOn,
        accountId: posts ? accountId : undefined,
        categoryId: posts && mine === "paid" ? categoryId : undefined,
      };
      const result = await settleUp({
        ...payment,
        saveId: saveId(payment),
        anyway,
      });
      if (!result.ok) {
        setError({ message: result.error, field: result.field });
        // The question is by the button; a toast would only say it twice.
        if (result.field !== "duplicate") toast.error(result.error);
        return;
      }
      toast.success("Payment recorded");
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
    from !== "" &&
    to !== "" &&
    from !== to &&
    amount.trim() !== "" &&
    (!posts || mine === "got" || categoryId !== "");

  function picker(
    id: string,
    label: string,
    value: string,
    onChange: (next: string) => void,
  ) {
    return (
      <div className="space-y-2">
        <Label htmlFor={id}>{label}</Label>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id}>
            {who(members.find((member) => member.id === value))}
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
    );
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Settle up"
      description="Money one person paid another"
    >
      <SheetBody>
        <div className="grid grid-cols-2 gap-3">
          {picker("settle-from", "Paid by", from, setFrom)}
          {picker("settle-to", "Paid to", to, setTo)}
        </div>
        <FormError>
          {error?.field === "toMember" ? error.message : null}
        </FormError>

        <FormRow
          id="settle-amount"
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
        {over > 0n ? (
          <p className="text-text-secondary text-sm" role="status">
            {owed > 0n
              ? `${format(over)} more than is owed. It counts as paid ahead.`
              : "Nothing is owed this way now. It counts as paid ahead."}
          </p>
        ) : null}

        <DatePicker
          id="settle-on"
          label="When"
          required
          value={settledOn}
          onChange={setSettledOn}
          max={today}
        />

        {mine && posting.allowed ? (
          <div className="space-y-3">
            <AccountSelect
              id="settle-account"
              label={
                mine === "got"
                  ? "In my records, paid into"
                  : "In my records, paid from"
              }
              accounts={posting.accounts}
              value={accountId}
              onChange={setAccountId}
              none="Leave out of my records"
            />
            {posts && mine === "paid" ? (
              <CategoryPicker
                id="settle-category"
                categories={posting.categories}
                value={categoryId}
                onChange={setCategoryId}
                invalid={error?.field === "categoryId"}
              />
            ) : null}
            {posts ? (
              <p className="text-text-secondary text-sm">
                {mine === "got"
                  ? "It comes into the account as money paid back, not as income."
                  : "It goes in as spending: your share of what they paid for."}
              </p>
            ) : null}
          </div>
        ) : mine && !posting.allowed ? (
          <p className="text-text-secondary text-sm">
            This group is in {currency.code}, so it stays out of your own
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
        {anyway ? "Save anyway" : "Save payment"}
      </SheetActions>
    </ResponsiveSheet>
  );
}
