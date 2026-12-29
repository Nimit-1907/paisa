"use client";

import * as React from "react";

import { getCategoryGuesses } from "@/actions/import";
import { useCurrency, useFormatMoney } from "@/components/profile-provider";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { Tile } from "@/components/shared/tile";
import { parseAmount } from "@/lib/amount";
import { nowLocal } from "@/lib/dates";
import { guessAccounts } from "@/lib/entry-account";
import type { KeywordMap } from "@/lib/import/category-guess";
import { parseQuickEntry } from "@/lib/quick-entry";
import { toast } from "@/lib/toast";

const NO_KEYWORDS: KeywordMap = { expense: {}, income: {} };

/** An amount first: "250 chai", "₹80 auto", "+500 refund". */
const AMOUNT_FIRST = /^\+?\s*(?:₹|rs\.?|inr)?\s*\d/i;

/**
 * "250 chai cash" as a record that is one tap from saved.
 *
 * Nothing is saved that has not been said first: the card shows what was
 * understood. With an amount, a category and an account it saves at once,
 * toast and Undo included. With anything missing it opens Add Record with
 * what it could read, so the line is never lost.
 *
 * The category is the person's own: the one they gave a note like it before.
 */
export function useTypedRecord(text: string, timeZone: string) {
  const sheet = useRecordSheet();
  const currency = useCurrency();
  const [keywords, setKeywords] = React.useState<KeywordMap>(NO_KEYWORDS);
  const [saving, setSaving] = React.useState(false);

  const amountFirst = AMOUNT_FIRST.test(text.trim());
  const asked = React.useRef(false);
  React.useEffect(() => {
    if (!amountFirst || asked.current) return;
    asked.current = true;
    getCategoryGuesses()
      .then((result) => {
        if (result.ok) setKeywords(result.data);
        // The next line typed asks again.
        else asked.current = false;
      })
      // A nicety: a named category still works without it, and anything
      // else opens the sheet.
      .catch((thrown: unknown) => {
        console.error("[records]", thrown);
        asked.current = false;
      });
  }, [amountFirst]);

  const data = sheet.sheetData;
  if (!amountFirst || !data || data.accounts.length === 0) return null;
  const { accounts, categories } = data;

  const parsed = parseQuickEntry(text, { accounts, categories, keywords });
  const amount = parsed.amount
    ? parseAmount(parsed.amount, currency.decimals)
    : null;
  if (!amount?.ok || amount.minor <= 0n) return null;

  // The account named, else the one this type of record last used.
  const accountId =
    parsed.accountId ??
    (guessAccounts({
      type: parsed.type,
      last: data.entryDefaults.lastAccounts,
      activeAccountIds: accounts.map((account) => account.id),
      current: { accountId: "", toAccountId: "" },
      chosenByHand: false,
    }).accountId ||
      null);

  const category = categories.find((each) => each.id === parsed.categoryId);
  const account = accounts.find((each) => each.id === accountId);
  const ready = Boolean(category && account);

  /** Add Record, with everything that could be read already in it. */
  function open() {
    sheet.openFilled({
      id: "quick",
      type: parsed.type,
      amount: amount && amount.ok ? amount.minor.toString() : "0",
      accountId: accountId ?? "",
      toAccountId: null,
      categoryId: parsed.categoryId,
      note: parsed.note,
      occurredAtLocal: nowLocal(timeZone),
      recurringRuleId: null,
    });
  }

  async function save() {
    if (saving) return;
    if (!category || !account) {
      open();
      return;
    }
    setSaving(true);
    try {
      const result = await sheet.save(
        {
          type: parsed.type,
          amount: parsed.amount ?? "",
          accountId: account.id,
          toAccountId: null,
          categoryId: category.id,
          note: parsed.note,
          payee: null,
          tags: [],
          occurredAt: nowLocal(timeZone),
        },
        { editingId: null },
      );
      if (!result.ok) toast.error(result.error);
    } catch (thrown) {
      console.error("[records]", thrown);
      toast.error("Could not save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return {
    minor: amount.minor,
    income: parsed.type === "income",
    note: parsed.note,
    category,
    account,
    ready,
    saving,
    open,
    save,
  };
}

export function TypedRecord({
  typed,
}: {
  typed: NonNullable<ReturnType<typeof useTypedRecord>>;
}) {
  const format = useFormatMoney();
  const amount = format(typed.minor, { signDisplay: "never", paise: "trim" });
  const what = typed.note ?? (typed.ready ? typed.category!.name : "for what?");
  const next = typed.ready || typed.note;

  return (
    <div>
      <div className="bg-hero-glow text-on-hero rounded-control flex min-h-[68px] items-center gap-3 p-3">
        <button
          type="button"
          onClick={typed.open}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
        >
          <Tile
            size="lg"
            icon={typed.category?.icon ?? "Plus"}
            className="bg-on-hero/20 text-on-hero"
          />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold break-words">
              {typed.income ? "+" : ""}
              {amount} {what}
            </span>
            <span className="block text-sm">
              {typed.ready
                ? `${typed.category!.name}, ${typed.account!.name}, today`
                : typed.note
                  ? "Choose a category next"
                  : "Keep typing, or tap to fill it in"}
            </span>
          </span>
          <span className="sr-only">. Change</span>
        </button>
        {next ? (
          <button
            type="button"
            disabled={typed.saving}
            onClick={() => void typed.save()}
            className="bg-on-hero text-hero-bottom rounded-control pressable min-h-12 shrink-0 px-[18px] text-base font-semibold disabled:opacity-70"
          >
            {typed.ready ? "Save" : "Next"}
          </button>
        ) : null}
      </div>
      {typed.ready ? (
        <p className="text-text-secondary px-1 pt-2 text-sm">
          Tap the record to change its category, account or day.
        </p>
      ) : null}
    </div>
  );
}
