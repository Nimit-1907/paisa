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
import { UpiCard } from "@/components/groups/upi-card";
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
import type { GroupSettlement } from "@/lib/queries/groups";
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
  groupName,
  members,
  nets,
  waiting,
  today,
  posting,
  preset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  groupName: string;
  members: MemberChoice[];
  /**
   * What the group owes each member, once the payments still waiting
   * arrive; below zero, what they owe it.
   */
  nets: Map<string, bigint>;
  /** Payments nobody has confirmed yet. */
  waiting: GroupSettlement[];
  today: string;
  posting: Posting;
  preset?: SettlePreset;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const money = useFormatMoney();
  const format = (minor: bigint) => money(minor, { paise: "trim" });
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

  const paying = tryToMinor(amount || "0", currency.decimals) ?? 0n;
  // They said so first, and saving this is the answer to it.
  const answers =
    mine === "got" &&
    !anyway &&
    waiting.some(
      (payment) =>
        payment.state === "waiting" &&
        payment.fromMember === from &&
        payment.toMember === to &&
        BigInt(payment.amount) === paying,
    );

  // More than is owed is allowed, an advance; it is said, not refused.
  const owed = owedBetween(nets.get(from) ?? 0n, nets.get(to) ?? 0n);
  // One they already said they paid is counted in `nets`, so it is not extra.
  const over = from !== to && !answers && paying > owed ? paying - owed : 0n;
  // What you owed is spending; more than that is lent, as settle_split has it.
  const myNet = nets.get(me?.id ?? "") ?? 0n;
  const myDebt = myNet < 0n ? -myNet : 0n;
  const ahead = paying > myDebt ? paying - myDebt : 0n;
  const spends = mine === "paid" && ahead < paying;

  const receiver = members.find((member) => member.id === to);
  const payer = members.find((member) => member.id === from);
  const waits = receiver !== undefined && receiver.joined && !receiver.isMe;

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
        categoryId: posts && spends ? categoryId : undefined,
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
      toast.success(
        answers
          ? "Payment confirmed"
          : waits
            ? `Saved, waiting for ${receiver.name}`
            : "Payment recorded",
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
    from !== "" &&
    to !== "" &&
    from !== to &&
    amount.trim() !== "" &&
    (!posts || !spends || categoryId !== "");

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
        {answers ? (
          <p className="text-text-secondary text-sm" role="status">
            {`${payer?.name} already said they paid this. Saving confirms it.`}
          </p>
        ) : waits ? (
          <p className="text-text-secondary text-sm">
            {`It counts once ${receiver.name} says it arrived.`}
          </p>
        ) : null}

        {/* UPI is rupees only. */}
        {currency.code === "INR" && receiver && from !== to ? (
          <UpiCard
            key={receiver.id}
            groupId={groupId}
            groupName={groupName}
            person={receiver}
            amount={paying}
          />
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
            {posts && spends ? (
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
                  : ahead === 0n
                    ? "It goes in as spending: your share of what they paid for."
                    : spends
                      ? `${format(paying - ahead)} goes in as spending and ${format(ahead)} as money lent.`
                      : "It goes in as money lent, not as spending."}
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
