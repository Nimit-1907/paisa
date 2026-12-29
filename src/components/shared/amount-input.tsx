"use client";

import * as React from "react";

import { useCurrency } from "@/components/profile-provider";
import {
  AmountKeypad,
  useDockedKeypad,
  useKeepAboveKeypad,
  useTouchKeypad,
} from "@/components/shared/amount-keypad";
import { Input } from "@/components/ui/input";
import {
  caretInGrouped,
  cleanAmount,
  editGrouped,
  groupAmountText,
} from "@/lib/amount";
import { type CurrencySettings, usesIndianGrouping } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * An amount in an ordinary form field: the opening balance, onboarding's
 * balances, the filters' Min and Max.
 *
 * Like every amount field it never raises the device keyboard
 * (`inputMode="none"`): on a touch screen the in-app pad docks up from the
 * bottom while it has focus and goes with Done, and a physical keyboard
 * types into it as usual. It is drawn with its commas (2,14,000) and holds
 * the plain digits. Spread `FormRow`'s field props onto it.
 */
export function AmountInput({
  value,
  onChange,
  allowNegative = false,
  showSymbol = true,
  currency: given,
  placeholder,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "inputMode"> & {
  value: string;
  onChange: (next: string) => void;
  /** An opening balance can be below zero; a filter bound cannot. */
  allowNegative?: boolean;
  /** The currency symbol inside the field, on the left. */
  showSymbol?: boolean;
  /** Setup, where the currency has been picked but not saved yet. */
  currency?: CurrencySettings;
}) {
  const saved = useCurrency();
  const currency = given ?? saved;
  const touch = useTouchKeypad();
  const dock = useDockedKeypad();
  const ref = React.useRef<HTMLInputElement>(null);
  useKeepAboveKeypad(ref, touch && dock.open);

  const group = (text: string) =>
    groupAmountText(text, usesIndianGrouping(currency.symbol));
  const shown = group(value);
  // Where the caret goes once the commas have moved, in plain characters.
  const caret = React.useRef<number | null>(null);
  const forward = React.useRef(false);
  const [, redraw] = React.useReducer((count: number) => count + 1, 0);

  React.useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    const at = caretInGrouped(ref.current.value, caret.current);
    caret.current = null;
    ref.current.setSelectionRange(at, at);
  });

  return (
    <div {...dock.bind}>
      <div className="relative">
        {showSymbol ? (
          <span className="text-text-secondary pointer-events-none absolute inset-y-0 left-3 flex items-center text-base">
            {currency.symbol}
          </span>
        ) : null}
        <Input
          {...props}
          ref={ref}
          type="text"
          inputMode="none"
          autoComplete="off"
          placeholder={placeholder ? group(placeholder) : undefined}
          value={shown}
          onKeyDown={(event) => {
            forward.current = event.key === "Delete";
            props.onKeyDown?.(event);
          }}
          onChange={(event) => {
            const field = event.target;
            const edit = editGrouped(
              field.value,
              field.selectionStart ?? field.value.length,
              shown,
              forward.current,
            );
            const next = cleanAmount(edit.text, currency.decimals, value, {
              allowNegative,
            });
            // Less whatever was refused: a letter, or one place too many.
            caret.current = Math.max(
              0,
              edit.kept - (edit.text.length - next.length),
            );
            // A refused key changes nothing, and the caret still needs putting
            // back where it was.
            redraw();
            onChange(next);
          }}
          className={cn("amount", showSymbol && "pl-9", className)}
        />
      </div>

      {touch && dock.open ? (
        <AmountKeypad
          variant="dock"
          value={value}
          onChange={onChange}
          decimals={currency.decimals}
          allowNegative={allowNegative}
          onDone={() => ref.current?.blur()}
        />
      ) : null}
    </div>
  );
}
