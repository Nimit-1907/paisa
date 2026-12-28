"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { createAccount, updateAccount } from "@/actions/accounts";
import type { AccountView } from "@/components/accounts/types";
import { useCurrency, useFormatMoney } from "@/components/profile-provider";
import { Tile, tintBackground } from "@/components/shared/tile";
import { TintPicker } from "@/components/shared/tint-picker";
import { IconPicker } from "@/components/shared/icon-picker";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/shared/amount-input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_TINT, type TintKey, isTint } from "@/lib/tokens";
import { ACCOUNT_TYPE_ICONS, DEFAULT_ACCOUNT_ICON } from "@/lib/icons";
import { minorToAmountText } from "@/lib/amount";
import { tryToMinor } from "@/lib/money";
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABELS,
  type AccountType,
} from "@/lib/schemas/accounts";
import { cn } from "@/lib/utils";

/**
 * Add or edit an account.
 *
 * One sheet for both: the fields are identical, and two components would mean
 * two places to keep the validation and the pickers in step.
 */
export function AccountFormSheet({
  open,
  onOpenChange,
  account,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Omitted when adding. */
  account?: AccountView;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const formatMoney = useFormatMoney();

  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<AccountType>("bank");
  const [icon, setIcon] = React.useState<string>(DEFAULT_ACCOUNT_ICON);
  const [tint, setTint] = React.useState<TintKey>(DEFAULT_TINT);
  const [initialBalance, setInitialBalance] = React.useState("");
  const [includeInTotal, setIncludeInTotal] = React.useState(true);
  const [creditLimit, setCreditLimit] = React.useState("");
  const [dueDay, setDueDay] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [field, setField] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Reset when the sheet opens, or when it is pointed at a different account.
  // Keyed on the id rather than the object: a router.refresh while the sheet
  // is open hands over a new object, and depending on that would wipe
  // whatever the user had typed.
  const accountId = account?.id;

  React.useEffect(() => {
    if (!open) return;

    setName(account?.name ?? "");
    setType(account?.type ?? "bank");
    setIcon(account?.icon ?? ACCOUNT_TYPE_ICONS[account?.type ?? "bank"]);
    setTint(
      isTint(account?.tint ?? "") ? (account!.tint as TintKey) : DEFAULT_TINT,
    );
    setInitialBalance(
      account
        ? // A loan is typed as what is owed, a positive number; it is stored
          // below zero, like a card's balance.
          account.type === "loan"
          ? minorToAmountText(
              (-BigInt(account.initialBalance)).toString(),
              currency.decimals,
            )
          : minorToAmountText(account.initialBalance, currency.decimals, {
              keepSign: true,
            })
        : "",
    );
    setCreditLimit(
      account?.creditLimit
        ? minorToAmountText(account.creditLimit, currency.decimals)
        : "",
    );
    setDueDay(account?.dueDay ?? null);
    setIncludeInTotal(account?.includeInTotal ?? true);
    setError(null);
    setField(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, accountId, currency.decimals]);

  const typed = initialBalance.trim()
    ? tryToMinor(initialBalance, currency.decimals)
    : 0n;
  // What will be stored: a loan's "amount owed" is a balance below zero.
  const parsedBalance =
    typed !== null && type === "loan" ? -(typed < 0n ? -typed : typed) : typed;

  async function save() {
    setSaving(true);
    setError(null);
    setField(null);

    try {
      const payload = {
        name,
        type,
        icon,
        tint,
        initialBalance:
          type === "loan" && parsedBalance !== null
            ? minorToAmountText(parsedBalance.toString(), currency.decimals, {
                keepSign: true,
              })
            : initialBalance,
        includeInTotal,
        creditLimit: type === "card" ? creditLimit : undefined,
        dueDay: type === "card" ? dueDay : null,
      };

      const result = account
        ? await updateAccount({ ...payload, id: account.id })
        : await createAccount(payload);

      if (!result.ok) {
        setError(result.error);
        setField(result.field ?? null);
        toast.error(result.error);
        return;
      }

      toast.success(account ? "Account updated" : "Account added");
      onOpenChange(false);
      // revalidatePath marks the cache; this is what makes the open page
      // actually re-render with the new data.
      router.refresh();
    } catch (thrown) {
      console.error("[accounts]", thrown);
      const message = "Could not save the account. Check your connection.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={account ? "Edit account" : "New account"}
      description={
        account
          ? "Changing the opening balance moves every balance that follows it."
          : "Cash, a bank account, a card or a wallet: anything money sits in."
      }
    >
      <SheetBody>
        <FormRow
          id="account-name"
          label="Name"
          error={field === "name" ? (error ?? undefined) : undefined}
        >
          {(props) => (
            <Input
              {...props}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="HDFC Savings"
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the sheet has just been opened; this is the field it was opened for.
              autoFocus={!account}
            />
          )}
        </FormRow>

        <div className="space-y-1.5">
          <Label htmlFor="account-type">Type</Label>
          {/* Six options wrap to two rows, which a segmented control does
              not do, this is a pill set, like the date presets. */}
          <div
            id="account-type"
            role="radiogroup"
            aria-label="Account type"
            className="flex flex-wrap gap-1.5"
          >
            {ACCOUNT_TYPES.map((value) => {
              const active = value === type;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    // A loan's field is what is owed, typed positive; every
                    // other type's is a signed balance. Moving between them
                    // keeps the same debt rather than flipping it into money.
                    if (type === "loan" && value !== "loan") {
                      setInitialBalance((text) =>
                        text.trim() && !text.trim().startsWith("-")
                          ? `-${text.trim()}`
                          : text,
                      );
                    } else if (type !== "loan" && value === "loan") {
                      setInitialBalance((text) =>
                        text.trim().replace(/^-/, ""),
                      );
                    }
                    setType(value);
                    // Only follow the type if the user has not chosen an icon
                    // of their own.
                    if (!account && icon === ACCOUNT_TYPE_ICONS[type]) {
                      setIcon(ACCOUNT_TYPE_ICONS[value]);
                    }
                  }}
                  className={cn(
                    "pressable flex h-11 items-center rounded-full px-3.5 text-sm font-semibold",
                    "duration-[120ms] transition-[background-color,box-shadow,border-color] motion-reduce:transition-none",
                    active
                      ? "accent-sm bg-surface text-text"
                      : "bg-surface-muted text-text-secondary hoverable:bg-hairline border border-transparent",
                  )}
                >
                  {ACCOUNT_TYPE_LABELS[value]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Icon and colour</Label>
          <div className="flex items-center gap-3">
            {/* The tile exactly as the lists will draw it. */}
            <Tile tint={tint} icon={icon} size="lg" />
            <TintPicker value={tint} onChange={setTint} className="flex-1" />
          </div>
          <IconPicker
            value={icon}
            onChange={setIcon}
            tintClass={tintBackground(tint)}
          />
        </div>

        <FormRow
          id="account-balance"
          label={type === "loan" ? "Amount owed" : "Opening balance"}
          error={field === "initialBalance" ? (error ?? undefined) : undefined}
          hint={
            parsedBalance !== null
              ? `Starts at ${formatMoney(parsedBalance)}`
              : undefined
          }
        >
          {(props) => (
            <AmountInput
              {...props}
              value={initialBalance}
              onChange={setInitialBalance}
              // A credit card starts below zero; a loan is typed as owed.
              allowNegative={type !== "loan"}
              placeholder="0"
            />
          )}
        </FormRow>

        {type === "card" ? (
          <div className="grid grid-cols-2 gap-3">
            <FormRow
              id="account-limit"
              label="Credit limit"
              error={field === "creditLimit" ? (error ?? undefined) : undefined}
            >
              {(props) => (
                <AmountInput
                  {...props}
                  value={creditLimit}
                  onChange={setCreditLimit}
                  placeholder="None"
                />
              )}
            </FormRow>
            <div className="space-y-1.5">
              <Label htmlFor="account-due-day">Bill due on</Label>
              <Select
                value={dueDay === null ? "none" : String(dueDay)}
                onValueChange={(next) =>
                  setDueDay(next === "none" ? null : Number(next))
                }
              >
                <SelectTrigger id="account-due-day">
                  {dueDay === null ? "Not set" : `The ${dueDayLabel(dueDay)}`}
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not set</SelectItem>
                  {DUE_DAYS.map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      The {dueDayLabel(day)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 rounded-control border px-3 py-2.5">
          <div className="min-w-0">
            <Label htmlFor="include-in-total">Include in total</Label>
            <p className="text-text-secondary mt-0.5 text-xs">
              Off for accounts you track but do not count as yours.
            </p>
          </div>
          <Switch
            id="include-in-total"
            checked={includeInTotal}
            onCheckedChange={setIncludeInTotal}
          />
        </div>

        {error && !field ? (
          <p role="alert" className="text-expense text-sm">
            {error}
          </p>
        ) : null}
      </SheetBody>

      <SheetFooter>
        <Button
          variant="outline"
          size="touch"
          className="flex-1"
          onClick={() => onOpenChange(false)}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button
          size="touch"
          className="flex-1"
          onClick={save}
          disabled={saving || name.trim().length === 0}
        >
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : account ? (
            "Save changes"
          ) : (
            "Add account"
          )}
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}

const DUE_DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

/** "1st", "22nd", "31st". */
function dueDayLabel(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return `${day}th`;
  return `${day}${["th", "st", "nd", "rd"][day % 10] ?? "th"}`;
}
