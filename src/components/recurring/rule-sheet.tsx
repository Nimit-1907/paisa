"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Check, Loader2 } from "@/components/icons";
import { toast } from "@/lib/toast";

import { createRecurringRule, updateRecurringRule } from "@/actions/recurring";
import { useCurrency } from "@/components/profile-provider";
import { AmountDisplay } from "@/components/records/amount-field";
import { DatePicker, formatDay } from "@/components/shared/date-picker";
import {
  type AccountOption,
  AccountSelect,
  CategoryGrid,
  type CategoryOption,
  TypeTabs,
} from "@/components/shared/entry-pickers";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Stepper } from "@/components/shared/stepper";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { minorToAmountText } from "@/lib/amount";
import { describeSchedule } from "@/lib/recurrence";
import type { RecurringRule } from "@/lib/recurring-rule";
import {
  RECURRENCE_FREQUENCIES,
  REPEAT_LABELS,
  type RecurrenceFrequency,
  type TransactionType,
} from "@/lib/schemas/transactions";

/**
 * Create or edit a recurring rule. The only place a rule is made.
 *
 * `rule` null is a new one: it starts today, monthly, on the first
 * account. A new rule whose first date is today or past posts that
 * occurrence as it saves.
 *
 * The same template a record has, type, amount, category, account, note,
 * plus the schedule. Nothing here touches the records the rule has already
 * created: changing the rent to ₹24,000 is a statement about next month, not
 * a correction of the last three.
 *
 * "Next due" doubles as the schedule's anchor, so moving a monthly rule to
 * the 31st is one date to change rather than two fields that can disagree.
 */
/** What a new rule can start from. */
export type RulePrefill = {
  type: "expense" | "income";
  /** Minor units. */
  amount: bigint;
  accountId: string;
  categoryId: string;
  note: string;
  frequency: RecurrenceFrequency;
  /** `yyyy-mm-dd`. */
  nextRunOn: string;
  /** The day of the month aimed at, when not the first date's own. */
  anchorDay?: number;
};

export function RuleSheet({
  open,
  onOpenChange,
  rule,
  accounts,
  categories,
  today,
  prefill = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rule: RecurringRule | null;
  /** A new rule's starting values: a suggestion taken up. */
  prefill?: RulePrefill | null;
  accounts: AccountOption[];
  categories: CategoryOption[];
  /** Today where the user is, `yyyy-mm-dd`. */
  today: string;
}) {
  const router = useRouter();
  const currency = useCurrency();

  const [type, setType] = React.useState<TransactionType>("expense");
  const [amount, setAmount] = React.useState("");
  const [accountId, setAccountId] = React.useState("");
  const [toAccountId, setToAccountId] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [note, setNote] = React.useState("");
  const [frequency, setFrequency] =
    React.useState<RecurrenceFrequency>("monthly");
  const [interval, setInterval] = React.useState("1");
  const [nextRunOn, setNextRunOn] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errorField, setErrorField] = React.useState<string | null>(null);

  const ruleId = rule?.id ?? null;

  // Keyed on the id, not the object: a revalidation underneath must not wipe
  // what is half-typed.
  React.useEffect(() => {
    if (!open) return;

    if (!rule) {
      setType(prefill?.type ?? "expense");
      setAmount(
        prefill ? minorToAmountText(prefill.amount, currency.decimals) : "",
      );
      setAccountId(prefill?.accountId ?? accounts[0]?.id ?? "");
      setToAccountId("");
      setCategoryId(prefill?.categoryId ?? "");
      setNote(prefill?.note ?? "");
      setFrequency(prefill?.frequency ?? "monthly");
      setInterval("1");
      setNextRunOn(prefill?.nextRunOn ?? today);
      setEndDate("");
      setError(null);
      setErrorField(null);
      return;
    }

    setType(rule.type);
    setAmount(minorToAmountText(rule.amount, currency.decimals));
    setAccountId(rule.accountId);
    setToAccountId(rule.toAccountId ?? "");
    setCategoryId(rule.categoryId ?? "");
    setNote(rule.note ?? "");
    setFrequency(rule.frequency);
    setInterval(String(rule.interval));
    // dueOn is null for a rule that is paused or has run out, and its cursor
    // can be months behind. Offering that stale date would re-anchor the
    // schedule into the past on save, and the generator would answer with a
    // pile of back-dated records.
    setNextRunOn(
      rule.dueOn ?? (rule.nextRunOn > today ? rule.nextRunOn : today),
    );
    setEndDate(rule.endDate ?? "");
    setError(null);
    setErrorField(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ruleId]);

  const visibleCategories = categories.filter(
    (category) => category.kind === (type === "income" ? "income" : "expense"),
  );

  // Validated here rather than coerced: Number("") and Number("0") both fall
  // back to 1, which saves a schedule the user did not type.
  const intervalNumber = /^\d+$/.test(interval.trim())
    ? Number(interval.trim())
    : null;
  const intervalError =
    intervalNumber === null
      ? "Use a whole number."
      : intervalNumber < 1
        ? "Repeat at least every 1."
        : intervalNumber > 365
          ? "That is too far apart."
          : null;

  const preview =
    nextRunOn && intervalNumber !== null && !intervalError
      ? describeSchedule({
          frequency,
          interval: intervalNumber,
          startDate: nextRunOn,
        })
      : "";

  async function save() {
    if (intervalError || intervalNumber === null) {
      setError(intervalError);
      setErrorField("interval");
      return;
    }

    setSaving(true);
    setError(null);
    setErrorField(null);

    try {
      const values = {
        type,
        amount,
        accountId,
        toAccountId: type === "transfer" ? toAccountId || null : null,
        categoryId: type === "transfer" ? null : categoryId || null,
        note: note.trim() ? note.trim() : null,
        frequency,
        interval: intervalNumber,
        nextRunOn,
        endDate: endDate || null,
      };

      const result = rule
        ? await updateRecurringRule({ id: rule.id, ...values })
        : await createRecurringRule({
            ...values,
            // A suggestion's month-end aim, while its first date stands.
            anchorDay:
              prefill?.anchorDay && nextRunOn === prefill.nextRunOn
                ? prefill.anchorDay
                : undefined,
          });

      if (!result.ok) {
        setError(result.error);
        setErrorField(result.field ?? null);
        toast.error(result.error);
        return;
      }

      if (rule) {
        toast.success("Rule saved. Future occurrences updated.");
      } else {
        const posted =
          "created" in result.data ? Number(result.data.created) : 0;
        toast.success(
          posted > 0
            ? `Rule created. ${posted} due ${posted === 1 ? "record was" : "records were"} added.`
            : "Rule created.",
        );
      }
      onOpenChange(false);
      router.refresh();
    } catch (thrown) {
      // Without this the sheet would sit on "Saving…" for ever.
      console.error("[recurring]", thrown);
      const message = "Could not save. Check your connection and try again.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const canSave =
    amount.trim() !== "" &&
    accountId !== "" &&
    nextRunOn !== "" &&
    intervalError === null &&
    (type === "transfer" ? toAccountId !== "" : categoryId !== "");

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={rule ? "Edit recurring" : "New recurring"}
      description={
        rule
          ? "Changes apply to future occurrences only."
          : "Added automatically on each due date."
      }
    >
      <SheetBody>
        <TypeTabs
          value={type}
          onChange={(next) => {
            setType(next);
            setCategoryId("");
            setToAccountId("");
          }}
        />

        <AmountDisplay value={amount} onChange={setAmount} tone={type} />

        {type === "transfer" ? (
          <>
            <AccountSelect
              id="rule-from-account"
              label="From"
              accounts={accounts}
              value={accountId}
              onChange={setAccountId}
            />
            <AccountSelect
              id="rule-to-account"
              label="To"
              accounts={accounts.filter((account) => account.id !== accountId)}
              value={toAccountId}
              onChange={setToAccountId}
              error={
                errorField === "toAccountId" ? (error ?? undefined) : undefined
              }
            />
          </>
        ) : (
          <>
            <CategoryGrid
              categories={visibleCategories}
              value={categoryId}
              onChange={setCategoryId}
              error={
                errorField === "categoryId" ? (error ?? undefined) : undefined
              }
            />

            <AccountSelect
              id="rule-account"
              label="Account"
              accounts={accounts}
              value={accountId}
              onChange={setAccountId}
            />
          </>
        )}

        <FormRow id="rule-note" label="Note" hint="Shown on every record">
          {(props) => (
            <Input
              {...props}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Rent to landlord"
              maxLength={500}
            />
          )}
        </FormRow>

        <div className="space-y-2 rounded-control border p-3">
          <Label id="rule-frequency-label">Repeats</Label>

          <SegmentedControl
            label="Repeats"
            value={frequency}
            onChange={setFrequency}
            options={RECURRENCE_FREQUENCIES.map((value) => ({
              value,
              label: REPEAT_LABELS[value],
            }))}
          />

          <div className="grid grid-cols-2 gap-2 pt-1">
            <FormRow
              id="rule-interval"
              label="Every"
              error={
                // Shown as soon as it is wrong, rather than only on save:
                // the Save button is disabled, and a disabled button with no
                // explanation is the worst of both.
                intervalError ??
                (errorField === "interval" ? (error ?? undefined) : undefined)
              }

              required
            >
              {(props) => (
                <Stepper
                  id={props.id}
                  label="Every how many"
                  value={interval}
                  onChange={setInterval}
                />
              )}
            </FormRow>

            <DatePicker
              id="rule-next"
              label={rule ? "Next due" : "First on"}
              required
              value={nextRunOn}
              onChange={setNextRunOn}
              invalid={errorField === "nextRunOn"}
            />
          </div>

          <DatePicker
            id="rule-end"
            label="Until"
            placeholder="No end date"
            clearable
            value={endDate}
            onChange={setEndDate}
            min={nextRunOn || undefined}
            invalid={errorField === "endDate"}
          />

          {errorField === "nextRunOn" || errorField === "endDate" ? (
            <p role="alert" className="text-expense text-sm">
              {error}
            </p>
          ) : null}

          {preview ? (
            <p className="text-text-secondary text-sm" aria-live="polite">
              {preview}, starting {formatDay(nextRunOn)}
            </p>
          ) : null}
        </div>

        {error && !errorField ? (
          <p role="alert" className="text-expense text-sm">
            {error}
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
          onClick={() => void save()}
          disabled={saving || !canSave}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-4" aria-hidden="true" />
          )}
          {rule ? "Save rule" : "Create rule"}
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
