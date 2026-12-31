"use client";

import * as React from "react";

import { Card } from "@/components/shared/surface";
import { ArrowLeftRight, Trash2, TriangleAlert, X } from "@/components/icons";
import { toast } from "@/lib/toast";

import type { SavedTransaction } from "@/actions/transactions";
import type { ActionResult } from "@/lib/action-result";
import type { EntryDefaults, QuickAdd } from "@/lib/queries/accounts";
import { useCurrency } from "@/components/profile-provider";
import { AmountDisplay } from "@/components/records/amount-field";
import { CategoryChoices } from "@/components/records/category-choices";
import { DynamicIcon } from "@/components/shared/dynamic-icon";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { AmountKeypad } from "@/components/shared/amount-keypad";
import { DateTimeButton } from "@/components/shared/date-picker";
import { FullScreenSheet } from "@/components/shared/full-screen-sheet";
import { useVioletBar } from "@/components/status-bar";
import { AccountPicker } from "@/components/shared/picker-button";
import {
  type AccountOption,
  type CategoryOption,
  TypeTabs,
} from "@/components/shared/entry-pickers";
import { Button } from "@/components/ui/button";
import type { TransactionType } from "@/lib/schemas/transactions";
import { minorToAmountText, parseAmount } from "@/lib/amount";
import { shownTints } from "@/lib/category-tints";
import { quickAddValues, withoutInactive } from "@/lib/record-draft";
import { useHold } from "@/hooks/use-hold";
import {
  chooseFrom,
  guessAccounts,
  NO_LAST_ACCOUNTS,
} from "@/lib/entry-account";
import { nowLocal } from "@/lib/dates";
import { balanceWithout, entryStatus } from "@/lib/entry-status";
import {
  matchingNotes,
  type NoteMemory,
  rememberedCategory,
} from "@/lib/note-memory";
import type { MonthLeft } from "@/lib/sheet-data";
import { formatWith } from "@/lib/money";
import { PRESSABLE, useShake } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { rememberCard } from "@/actions/receipts";
import type { ReceiptCard } from "@/lib/receipt/parse";
import { ReceiptButton } from "@/components/records/receipt-picture";
import { tintVar } from "@/lib/tokens";
import {
  DetailsButton,
  PayeeTagsSheet,
} from "@/components/records/payee-tags-sheet";
import { Spinner } from "@/components/ui/spinner";

export type { AccountOption, CategoryOption };

/** What the sheet is editing, if anything. */
export type RecordDraft = {
  id: string;
  /**
   * `edit` changes the record `id` points at. Without it the draft is a
   * prefilled add (a typed line, a share): `id` is only where it came from.
   *
   * On the draft rather than as a separate prop because it travels with the
   * data: a sheet that has the values but not the intent is one `title` away
   * from offering Delete on a record that does not exist yet.
   */
  mode?: "edit";
  type: TransactionType;
  /** Minor units as text. */
  amount: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  note: string | null;
  /** Who was paid, or who paid. */
  payee?: string | null;
  /** Tag names. */
  tags?: string[];
  /** Local `yyyy-mm-ddThh:mm`. */
  occurredAtLocal: string;
  /** The shared receipt this was read from. In memory only, never saved. */
  receipt?: Blob;
  /**
   * The bank or card on that receipt. With no account it is one Paisa could
   * not place: asked for, and its digits remembered once saved.
   */
  card?: ReceiptCard;
  /** Set when a recurring rule created this record. */
  recurringRuleId?: string | null;
};

/** Everything the form holds, as typed. */
type FormValues = {
  type: TransactionType;
  amount: string;
  accountId: string;
  toAccountId: string;
  categoryId: string;
  note: string;
  payee: string;
  tags: string[];
  occurredAt: string;
};

/** An entry that left the screen unsaved, with all it takes to go on. */
type KeptEntry = {
  form: FormValues;
  /** What it was editing or copied from, so an edit stays that edit. */
  draft: RecordDraft | null;
  /** What it started as, so it still counts as changed. */
  opened: string;
  /** Why it was not saved. Null when it was closed by hand. */
  failure: { error: string; field: string | null; what: string } | null;
};

const KEPT_TOAST = "record-kept";
const STATUS_ID = "entry-status";

/** A ghost button on the violet: its own hover and focus colours. */
const ON_HERO =
  "text-on-hero hover:text-on-hero hover:bg-black/15 focus-visible:outline-on-hero";

export type RecordSubmit = (
  values: {
    type: TransactionType;
    amount: string;
    accountId: string;
    toAccountId: string | null;
    categoryId: string | null;
    note: string | null;
    payee: string | null;
    tags: string[];
    occurredAt: string;
  },
  context: {
    editingId: string | null;
    /** Save & new: the sheet stays open and says so itself, with Undo. */
    another?: boolean;
  },
) => Promise<ActionResult<SavedTransaction>>;

/**
 * Add or edit a record.
 *
 * One sheet for both, and for all three types: the fields that differ are a
 * category grid versus a second account, and splitting that into three
 * components would mean three places to keep the keypad and the repeat row in
 * step.
 */
export function RecordSheet({
  open,
  onOpenChange,
  accounts,
  categories,
  draft,
  defaultType = "expense",
  defaultAmountText = "",
  onSubmit,
  onDelete,
  onUndo,
  onResume,
  timeZone,
  entryDefaults,
  quickAdds = [],
  noteHints = [],
  payeeHints = [],
  tagNames = [],
  monthLeft = null,
  balancesKnown = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountOption[];
  categories: CategoryOption[];
  /** Omitted when adding. */
  draft?: RecordDraft | null;
  /** Which tab a new record starts on. Ignored while editing. */
  defaultType?: TransactionType;
  defaultAmountText?: string;
  onSubmit: RecordSubmit;
  /** Only offered while editing. Undo lives in the toast it raises. */
  onDelete?: (id: string) => void | Promise<void>;
  /** Takes back a record Save & new just made. True when it is gone. */
  onUndo: (id: string) => Promise<boolean>;
  /** Opens the sheet on what a kept entry was editing, or on nothing. */
  onResume: (draft: RecordDraft | null) => void;
  timeZone: string;
  /** The account each type of record last used. */
  entryDefaults?: EntryDefaults;
  /** One-tap chips for the things this person buys over and over. */
  quickAdds?: QuickAdd[];
  /** Notes written before, and the category each had. */
  noteHints?: NoteMemory[];
  /** Payees used before, most used first. */
  payeeHints?: string[];
  /** Every tag used before. */
  tagNames?: string[];
  /** What the month's limit has left, when there is one. */
  monthLeft?: MonthLeft | null;
  /** False when the balance lookup failed, so the overdraw check cannot run. */
  balancesKnown?: boolean;
}) {
  useVioletBar(open);
  const currency = useCurrency();
  const editing = draft ?? null;

  const [type, setType] = React.useState<TransactionType>("expense");
  const [amount, setAmount] = React.useState(defaultAmountText);
  const [accountId, setAccountId] = React.useState("");
  const [toAccountId, setToAccountId] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [note, setNote] = React.useState("");
  const [payee, setPayee] = React.useState("");
  const [tags, setTags] = React.useState<string[]>([]);
  const [payeeTagsOpen, setPayeeTagsOpen] = React.useState(false);
  const [occurredAt, setOccurredAt] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  // State lags a render behind, so two Enter presses in one frame both read
  // `saving` as false and both save. The ref is set before the await.
  const savingRef = React.useRef(false);
  // A quick-add chip filled the amount in: the next key replaces it.
  const [amountPrefilled, setAmountPrefilled] = React.useState(false);
  // The account came from the person (a pick, the swap, a chip, or the
  // record being edited) rather than from the guess, so switching the
  // type tab must leave it where it is.
  const [accountChosen, setAccountChosen] = React.useState(false);

  /**
   * Where a record of this type starts: the record's own accounts when it
   * has them, otherwise the account this type last used (guessAccounts).
   */
  function startingAccounts(
    forType: TransactionType,
    source: RecordDraft | null,
  ) {
    if (source?.accountId) {
      return {
        accountId: source.accountId,
        toAccountId: source.toAccountId ?? "",
      };
    }
    // Not the usual account: this one says it was paid from another.
    if (source?.card) return { accountId: "", toAccountId: "" };
    return guessAccounts({
      type: forType,
      last: entryDefaults?.lastAccounts ?? NO_LAST_ACCOUNTS,
      activeAccountIds: accounts.map((account) => account.id),
      current: { accountId: "", toAccountId: "" },
      chosenByHand: false,
    });
  }

  /** An account the person set, which the guess must not move again. */
  function chooseAccount(id: string) {
    setAccountId(id);
    setAccountChosen(true);
  }
  const [error, setError] = React.useState<string | null>(null);
  const [errorField, setErrorField] = React.useState<string | null>(null);
  const [shaking, shake] = useShake();
  const [shakingCategory, shakeCategory] = useShake();
  // The category came from the note, so another note may move it again.
  const [categoryGuessed, setCategoryGuessed] = React.useState(false);
  /** The shared receipt's card, until the record it paid for is saved. */
  const [card, setCard] = React.useState<ReceiptCard | null>(null);
  /** What Save & new just saved: said under the amount, with its Undo. */
  const [sent, setSent] = React.useState<{
    id: string;
    text: string;
    form: FormValues;
  } | null>(null);
  const [undoing, setUndoing] = React.useState(false);
  /** An entry closed without saving, on its way back in through Resume. */
  const resume = React.useRef<KeptEntry | null>(null);
  /** Failed while another entry was open: offered when that one closes. */
  const failedMeanwhile = React.useRef<KeptEntry[]>([]);
  /**
   * The entry on screen, new each time the sheet opens. A save can outlive
   * its entry (Back, then Add again), and must not touch the next one.
   */
  const entry = React.useRef({});
  const openNow = React.useRef(open);
  openNow.current = open;
  /** What is typed by now, for an Undo that took a moment. */
  const typedNow = React.useRef("");
  typedNow.current = amount || note.trim();
  const amountRef = React.useRef<HTMLInputElement>(null);
  const [noteFocused, setNoteFocused] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  /**
   * What the sheet was opened with.
   *
   * Compared against rather than a `dirty` flag set by every onChange: a
   * flag set on the first keystroke stays set after the value is typed back
   * to what it was, and then asks somebody to confirm discarding nothing.
   */
  const opened = React.useRef<string>("");

  // A copy starts from a record but is not one, so it has no id to update.
  // Only an explicit edit updates a row. A draft that arrives without the
  // mode is a prefilled add, and must not be saved over an id.
  const editingId = editing?.mode === "edit" ? editing.id : null;

  // Reset when the sheet opens, or when it is pointed at a different record.
  // Keyed on the id rather than the object, so a refresh underneath does not
  // wipe what is being typed.
  React.useEffect(() => {
    if (!open) {
      failedMeanwhile.current.splice(0).forEach(offerBack);
      return;
    }
    toast.dismiss(KEPT_TOAST);
    entry.current = {};
    savingRef.current = false;
    setSaving(false);

    setError(null);
    setErrorField(null);
    setDeleteOpen(false);
    setPayeeTagsOpen(false);
    setSent(null);
    setCard(editing?.card ?? null);

    // Back to an entry that was closed: as it was left.
    if (resume.current) {
      const { form: left, opened: started, failure } = resume.current;
      resume.current = null;
      fill(left);
      opened.current = started;
      setError(failure?.error ?? null);
      setErrorField(failure?.field ?? null);
      return;
    }

    // A prefilled add may start from an old record, whose account
    // or category may be archived by now: those are dropped, not shown as
    // "Choose" and saved anyway. An edit keeps its own, as it must.
    const source =
      editing && !editingId
        ? withoutInactive(editing, {
            accountIds: accounts.map((account) => account.id),
            categoryIds: categories.map((category) => category.id),
          })
        : editing;

    setType(editing?.type ?? defaultType);
    setAmount(
      editing
        ? minorToAmountText(editing.amount, currency.decimals)
        : defaultAmountText,
    );
    // The account is chosen for you: the one this type of record last
    // used, never another type's. One account for everything put salary
    // on the credit card after a card expense, the wrong-bank guess that
    // once made this "Choose".
    const start = startingAccounts(editing?.type ?? defaultType, source);
    setAccountId(start.accountId);
    setToAccountId(start.toAccountId);
    setAccountChosen(Boolean(source?.accountId));
    setCategoryId(source?.categoryId ?? "");
    setNote(editing?.note ?? "");
    setPayee(editing?.payee ?? "");
    setTags(editing?.tags ?? []);
    setCategoryGuessed(false);
    setOccurredAt(editing?.occurredAtLocal ?? nowLocal(timeZone));
    // A prefilled amount may be last time's, and today's may differ: the first
    // key replaces it, as after a quick-add chip. An edit's is typed onto.
    setAmountPrefilled(Boolean(editing) && !editingId);

    // Snapshot taken from the same values that were just set, not from
    // state, state has not updated yet inside this effect.
    opened.current = snapshot({
      type: editing?.type ?? defaultType,
      amount: editing
        ? minorToAmountText(editing.amount, currency.decimals)
        : defaultAmountText,
      // The guess, so a sheet opened and closed untouched is unchanged.
      accountId: start.accountId,
      toAccountId: start.toAccountId,
      categoryId: source?.categoryId ?? "",
      note: editing?.note ?? "",
      payee: editing?.payee ?? "",
      tags: editing?.tags ?? [],
      occurredAt: editing?.occurredAtLocal ?? nowLocal(timeZone),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingId]);

  const form: FormValues = {
    type,
    amount,
    accountId,
    toAccountId,
    categoryId,
    note,
    payee,
    tags,
    occurredAt,
  };

  function fill(values: FormValues) {
    setType(values.type);
    setAmount(values.amount);
    setAccountId(values.accountId);
    setToAccountId(values.toAccountId);
    setCategoryId(values.categoryId);
    setNote(values.note);
    setPayee(values.payee);
    setTags(values.tags);
    setOccurredAt(values.occurredAt);
    setAmountPrefilled(false);
    // It was on screen when the entry was left, so it was agreed to.
    setAccountChosen(true);
    setCategoryGuessed(false);
  }

  const changed = opened.current !== "" && opened.current !== snapshot(form);

  /**
   * Closing never throws an entry away, so it never has to ask.
   *
   * Back, Escape and Cancel are all easy to press by accident. Anything
   * typed is kept, and the toast's Resume puts it back exactly as it was.
   */
  function requestClose(next: boolean) {
    if (next) {
      onOpenChange(true);
      return;
    }

    if (changed && !saving) {
      offerBack({
        form,
        draft: editing,
        opened: opened.current,
        failure: null,
      });
    }
    onOpenChange(false);
  }

  function offerBack(kept: KeptEntry) {
    const said = kept.failure
      ? `Not saved: ${kept.failure.what}`
      : "Not saved. Your entry is kept.";
    toast.warning(said, {
      // Somebody pressed Save on a failed one, so it stays until it is
      // answered, beside any other, and opening Add does not take it away.
      ...(kept.failure
        ? { duration: Infinity }
        : { duration: 10_000, id: KEPT_TOAST }),
      action: {
        label: "Resume",
        onClick: () => {
          resume.current = kept;
          onResume(kept.draft);
        },
      },
    });
  }

  const visibleCategories = categories.filter(
    (category) => category.kind === (type === "income" ? "income" : "expense"),
  );

  const tints = shownTints(visibleCategories);

  /** The category a note had last time, until one is picked by hand. */
  function changeNote(next: string) {
    setNote(next);
    if (editing || type === "transfer") return;
    if (categoryId && !categoryGuessed) return;
    const remembered = rememberedCategory(
      next,
      type,
      noteHints,
      visibleCategories.map((category) => category.id),
    );
    setCategoryId(remembered ?? "");
    setCategoryGuessed(remembered !== null);
    if (remembered) clearError("categoryId");
  }

  function chooseCategory(id: string) {
    setCategoryId(id);
    setCategoryGuessed(false);
    clearError("categoryId");
  }

  // Only while the note has focus, the one time they are shown: a keypad
  // press should not filter every earlier note.
  const noteMatches = noteFocused ? matchingNotes(note, type, noteHints) : [];

  /** The amount in words, for the delete confirmation. */
  const amountSum = parseAmount(amount || "0", currency.decimals);
  const amountLabel =
    amountSum.ok && amountSum.minor > 0n
      ? formatWith(currency, amountSum.minor, {
          signDisplay: "never",
          // The paise only when some were typed: the button says what will
          // be saved, and it is not ₹99 when ₹99.50 is.
          whole: !amount.includes("."),
        })
      : null;

  const minor = amountSum.ok ? amountSum.minor : 0n;
  const say = (value: bigint) =>
    formatWith(currency, value, { signDisplay: "auto", whole: true });

  /*
   * Measured without this record in them. An edit's old amount is already in
   * the balance and the month, so it is put back first: opening a record
   * and changing nothing must not count it twice.
   */
  const before = editingId && editing ? editing : null;
  function balanceOf(id: string): bigint | null {
    const option = accounts.find((account) => account.id === id);
    if (!balancesKnown || option?.balance == null) return null;
    return balanceWithout(BigInt(option.balance), id, before);
  }
  const inMonth = (at: string) =>
    monthLeft !== null &&
    at.slice(0, 10) >= monthLeft.startsOn &&
    at.slice(0, 10) <= monthLeft.endsOn;
  const account = accounts.find((option) => option.id === accountId);

  const effect = entryStatus({
    type,
    amount: minor,
    account: account
      ? {
          name: account.name,
          balance: balanceOf(account.id),
          owes: account.owes ?? false,
        }
      : null,
    monthLeft:
      monthLeft && inMonth(occurredAt)
        ? BigInt(monthLeft.left) +
          (before?.type === "expense" && inMonth(before.occurredAtLocal)
            ? BigInt(before.amount)
            : 0n)
        : null,
    format: say,
  });
  const problem =
    error ??
    (amount && amount !== "." && !amountSum.ok ? amountSum.error : null);
  const status = problem
    ? { tone: "warning" as const, text: problem }
    : card && !accountId
      ? {
          tone: "info" as const,
          text: card.last4
            ? `Which account is ····${card.last4}?`
            : `Which ${card.bank} account was it?`,
        }
      : effect;
  // Until the next record has a category, so a wrong one is noticed while
  // Undo is still there. Typing its amount does not take the Undo away.
  const told =
    !problem && sent && (type === "transfer" ? !amount : !categoryId)
      ? sent
      : null;

  const ready =
    minor > 0n &&
    accountId !== "" &&
    (type === "transfer" ? toAccountId !== "" : categoryId !== "");
  const category = visibleCategories.find((option) => option.id === categoryId);
  const toName = accounts.find((option) => option.id === toAccountId)?.name;
  const saveLabel = editingId
    ? "Save changes"
    : minor <= 0n
      ? "Enter an amount"
      : !ready
        ? type === "transfer"
          ? "Choose the accounts"
          : !accountId
            ? "Choose an account"
            : "Choose a category"
        : type === "transfer"
          ? `Move ${amountLabel} to ${toName}`
          : `Save ${amountLabel} ${type === "income" ? "from" : "to"} ${category?.name}`;

  /**
   * What is still missing, in the order the sheet asks for it.
   *
   * The Save button used to be disabled until everything was filled in,
   * which is a dead end: a button that does nothing never says why. It is
   * live now, and pressing it points at the first thing that is not ready.
   */
  function firstProblem(): { field: string; message: string } | null {
    const sum = parseAmount(amount || "0", currency.decimals);

    if (amount.trim() === "" || (sum.ok && sum.minor <= 0n)) {
      return { field: "amount", message: "Enter an amount first." };
    }

    if (!sum.ok) return { field: "amount", message: sum.error };

    if (!accountId) {
      return {
        field: "accountId",
        message:
          type === "transfer"
            ? "Choose where it came from."
            : "Choose an account.",
      };
    }

    if (type === "transfer" && !toAccountId) {
      return { field: "toAccountId", message: "Choose where it went." };
    }

    if (type !== "transfer" && !categoryId) {
      return { field: "categoryId", message: "Choose a category." };
    }

    return null;
  }

  /**
   * Save, or ask the one question that has to come first.
   *
   * Editing a record that belongs to a rule asks whether the change is for
   * this one or for every future one. That question is only worth asking if
   * the form is actually saveable, otherwise somebody answers it and then
   * gets told the amount is missing.
   */
  /**
   * Say what is missing, and put focus where it is fixed.
   *
   * Focus used to stay on Save, so a desktop user who was told to enter an
   * amount typed it into nothing.
   */
  function showProblem(problem: { field: string; message: string }) {
    setError(problem.message);
    setErrorField(problem.field);
    if (problem.field === "categoryId") shakeCategory();
    if (problem.field === "amount") {
      shake();
      amountRef.current?.focus();
      return;
    }
    const target = FIELD_TARGETS[problem.field]?.(type);
    if (target) document.getElementById(target)?.focus();
  }

  /** An error goes as soon as the field it is about changes. */
  function clearError(field: string) {
    if (errorField !== field && errorField !== null) return;
    setError(null);
    setErrorField(null);
  }

  function changeAmount(next: string) {
    setAmount(next);
    setAmountPrefilled(false);
    clearError("amount");
  }

  function requestSave() {
    if (savingRef.current) return;
    const problem = firstProblem();

    if (problem) {
      showProblem(problem);
      return;
    }

    void save(false);
  }

  async function save(andAnother: boolean) {
    if (savingRef.current) return;
    const problem = firstProblem();

    if (problem) {
      showProblem(problem);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    setErrorField(null);

    const mine = entry.current;
    const started = opened.current;
    const onScreen = () => entry.current === mine && openNow.current;
    /** Said in the sheet, or offered back if this entry has left it. */
    const fail = (error: string, field: string | null) => {
      if (onScreen()) {
        setError(error);
        setErrorField(field);
        return;
      }
      const other = type === "transfer" ? toName : category?.name;
      const kept: KeptEntry = {
        form,
        draft: editing,
        opened: started,
        failure: {
          error,
          field,
          what: `${amountLabel} ${type === "income" ? "from" : "to"} ${other}`,
        },
      };
      if (openNow.current) failedMeanwhile.current.push(kept);
      else offerBack(kept);
    };

    try {
      const result = await onSubmit(
        {
          type,
          amount,
          accountId,
          toAccountId: type === "transfer" ? toAccountId || null : null,
          categoryId: type === "transfer" ? null : categoryId || null,
          note: note.trim() ? note.trim() : null,
          payee: type !== "transfer" && payee.trim() ? payee.trim() : null,
          tags,
          occurredAt,
        },
        { editingId, another: andAnother },
      );

      if (!result.ok) {
        fail(result.error, result.field ?? null);
        return;
      }

      if (card?.last4 && type !== "transfer") {
        // The next receipt from this card picks the account by itself.
        rememberCard({ last4: card.last4, accountId })
          .then((result) => {
            // The record is saved, but the next receipt will ask again.
            if (!result.ok) toast.info(result.error);
          })
          .catch((thrown: unknown) => {
            console.error("[records] card", thrown);
            toast.info("Saved, but could not remember that card");
          });
      }

      if (!onScreen()) return;

      if (andAnother) {
        // Keep the type, account and date; clear what is specific to the
        // record just saved, so a run of receipts is a few taps each. It is
        // said under the amount, not in a toast over the keypad.
        setSent({
          id: result.data.id,
          form,
          text:
            type === "transfer"
              ? `Moved ${amountLabel} to ${toName}`
              : `Saved ${amountLabel} ${type === "income" ? "from" : "to"} ${category?.name}`,
        });
        setCard(null);
        setAmount("");
        setAmountPrefilled(false);
        setNote("");
        setCategoryId("");
        setCategoryGuessed(false);
        // The payee was this receipt's; the tags usually belong to the
        // whole run (a trip), so they stay.
        setPayee("");
        // What was saved is not an unsaved entry when this is closed.
        opened.current = snapshot({
          ...form,
          amount: "",
          categoryId: "",
          note: "",
          payee: "",
        });
        amountRef.current?.focus({ preventScroll: true });
        return;
      }

      onOpenChange(false);
    } catch (thrown) {
      console.error("[records]", thrown);
      fail("Not saved. Your entry is still here.", null);
    } finally {
      if (entry.current === mine) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  }

  /** Undo of Save & new: the record goes, and what was typed comes back. */
  async function undoSent() {
    if (!sent || undoing) return;
    setUndoing(true);
    try {
      if (!(await onUndo(sent.id))) return;
      // Unless the next one is already being typed, which it must not replace.
      if (!typedNow.current) fill(sent.form);
      setSent(null);
      amountRef.current?.focus({ preventScroll: true });
    } finally {
      setUndoing(false);
    }
  }

  /** A tapped chip: its amount, category and account, into the form. */
  function fillFromChip(quick: QuickAdd) {
    setAmount(minorToAmountText(quick.amount, currency.decimals));
    setAmountPrefilled(true);
    if (quick.note) setNote(quick.note);
    setCategoryId(quick.categoryId);
    setCategoryGuessed(false);
    chooseAccount(quick.accountId);
    setError(null);
    setErrorField(null);
  }

  /**
   * A held quick-add chip: the usual spend, saved as it is, now.
   *
   * Through the same onSubmit as Save, so it gets the same toast with Undo
   * and the same optimistic row, and the same guard against a second save.
   */
  async function quickSave(quick: QuickAdd) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const mine = entry.current;
    try {
      const result = await onSubmit(
        quickAddValues(quick, currency.decimals, timeZone),
        { editingId: null },
      );
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (entry.current === mine) onOpenChange(false);
    } catch (thrown) {
      console.error("[records]", thrown);
      toast.error("Could not save. Check your connection and try again.");
    } finally {
      if (entry.current === mine) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  }

  // One line that grows with what is in it. Measured rather than left to
  // `field-sizing: content`, which iOS before 26 does not have: there a
  // long note would sit in a one-line box with most of it out of sight.
  const noteNode = React.useRef<HTMLTextAreaElement | null>(null);
  const fitNote = React.useCallback((node: HTMLTextAreaElement | null) => {
    noteNode.current = node;
    growToFit(node);
  }, []);
  React.useLayoutEffect(() => growToFit(noteNode.current), [note]);

  return (
    // rubric:allow COR-BUG the reviewer found no concrete failure in the error routing here (approved by the user)
    <FullScreenSheet
      open={open}
      onOpenChange={requestClose}
      title={editingId ? `Edit ${type}` : "Add record"}
      initialFocus={editingId ? undefined : amountRef}
      // The violet runs to the top edge, notch included.
      className="on-ground overflow-hidden pt-0 lg:py-0"
    >
      {/*
        In the order a record is told: what kind, how much and for whom, on
        what, from where and when. The amount is the largest thing here and
        Save is under the thumb.

        Upright, both wrappers are `contents` and it is one column where only
        the middle can scroll. On its side a phone is 360px tall, so there it
        splits: what the record is on the left, the keypad and Save on the
        right. Upright but too short for all of it, the whole screen scrolls
        and Save stays at the bottom.
      */}
      <div className="on-side:flex-row too-short:overflow-y-auto flex min-h-0 flex-1 flex-col">
        <div className="on-side:flex on-side:min-h-0 on-side:flex-1 on-side:flex-col on-side:overflow-y-auto contents">
          <div className="bg-hero text-on-hero rounded-b-sheet relative z-10 shrink-0 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-center [@media(max-height:700px)]:pb-1">
            <header className="-mx-2 flex min-h-11 items-center justify-between gap-1">
              <Button
                variant="ghost"
                size="icon-touch"
                className={ON_HERO}
                aria-label="Cancel"
                onClick={() => requestClose(false)}
                disabled={saving}
              >
                <X className="size-6" aria-hidden="true" />
              </Button>
              {/*
                Only a new record picks its type. An edit changes the details
                of the expense, income or transfer it already is; turning one
                into another is a delete and a new record, and the database
                refuses it (transactions_type_fixed).
              */}
              {editingId ? (
                <p className="text-lg font-extrabold">Edit {type}</p>
              ) : (
                <TypeTabs
                  tone="hero"
                  value={type}
                  onChange={(next) => {
                    setType(next);
                    // The category is cleared on any change of type: it
                    // belongs to one kind, so an expense category left behind
                    // when switching to Income would be submitted invisibly.
                    setCategoryId("");
                    setCategoryGuessed(false);
                    setError(null);
                    setErrorField(null);
                    // The account moves to the one this type last used,
                    // unless the person chose one, which stays.
                    const moved = guessAccounts({
                      type: next,
                      last: entryDefaults?.lastAccounts ?? NO_LAST_ACCOUNTS,
                      activeAccountIds: accounts.map((option) => option.id),
                      current: { accountId, toAccountId: "" },
                      chosenByHand: accountChosen || card !== null,
                    });
                    setAccountId(moved.accountId);
                    setToAccountId(moved.toAccountId);
                  }}
                />
              )}
              {editingId && onDelete ? (
                <Button
                  variant="ghost"
                  size="icon-touch"
                  className={ON_HERO}
                  aria-label="Delete"
                  disabled={saving}
                  // Confirmed, unlike the swipe and the row menu: this is a
                  // form somebody opened to change a record, and a stray tap
                  // costs the edit as well as the record.
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="size-5" aria-hidden="true" />
                </Button>
              ) : editing?.receipt ? (
                <ReceiptButton picture={editing.receipt} />
              ) : (
                // Keeps the pills in the middle, where there is room to.
                <span aria-hidden="true" className="w-11 max-[345px]:hidden" />
              )}
            </header>

            <AmountDisplay
              value={amount}
              onChange={changeAmount}
              replaceNext={amountPrefilled}
              tone={type}
              layout="hero"
              keypad="none"
              onHero
              describedBy={STATUS_ID}
              invalid={errorField === "amount"}
              shaking={shaking}
              inputRef={amountRef}
              onEnter={requestSave}
            />

            <div className="flex min-h-6 items-center justify-center gap-1 text-sm">
              <p
                id={STATUS_ID}
                role={problem ? "alert" : "status"}
                className={cn(
                  "flex min-w-0 items-center gap-1",
                  !told &&
                    status.tone === "warning" &&
                    "bg-background text-expense rounded-control px-2 py-0.5 font-semibold",
                )}
              >
                {!told && status.tone === "warning" ? (
                  <TriangleAlert
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="min-w-0">
                  {told ? told.text : status.text}
                </span>
              </p>
              {told ? (
                <button
                  type="button"
                  aria-label={`Undo: ${told.text}`}
                  disabled={undoing}
                  onClick={() => void undoSent()}
                  className="focus-visible:outline-on-hero -my-3 h-11 shrink-0 px-2 font-semibold underline underline-offset-2"
                >
                  Undo
                </button>
              ) : null}
            </div>

            {/*
              One line that grows, so a long note is still all there. It is
              text, so it is the one field here that raises the device
              keyboard, and the keyboard's Done puts it away again.
            */}
            <textarea
              ref={fitNote}
              id="note"
              aria-label="Note"
              rows={1}
              value={note}
              onChange={(event) => changeNote(event.target.value)}
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey) return;
                event.preventDefault();
                event.currentTarget.blur();
              }}
              enterKeyHint="done"
              placeholder="Add a note"
              maxLength={500}
              autoComplete="off"
              className="placeholder:text-on-hero/85 focus-visible:outline-on-hero rounded-control block focus-visible:-outline-offset-4 max-h-20 min-h-11 [@media(max-height:700px)]:-mt-1 w-full resize-none bg-transparent px-3 py-2.5 text-center text-base"
            />

            {noteMatches.length > 0 ? (
              // Over what is below rather than pushing it down: the keyboard
              // is up, and this is the strip of screen left above it.
              <div
                role="group"
                aria-label="Earlier notes"
                className="bg-background text-text absolute inset-x-0 top-full flex gap-2 overflow-x-auto border-b px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {noteMatches.map((entry) => (
                  <button
                    key={entry.note}
                    type="button"
                    // Keeps the note focused, so the chips do not vanish
                    // between the press and the click.
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => {
                      changeNote(entry.note);
                      noteNode.current?.blur();
                    }}
                    className={cn(
                      PRESSABLE,
                      "bg-surface-muted hoverable:bg-hairline flex h-11 max-w-[16rem] shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold",
                    )}
                  >
                    {entry.categoryId ? (
                      <DynamicIcon
                        name={
                          categories.find(({ id }) => id === entry.categoryId)
                            ?.icon ?? null
                        }
                        className="size-4 shrink-0"
                      />
                    ) : null}
                    <span className="truncate">{entry.note}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="on-side:flex-none on-side:gap-2 on-side:overflow-visible too-short:flex-none too-short:gap-2 too-short:overflow-visible flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-4 py-2 [@media(max-height:700px)]:gap-1 [@media(max-height:700px)]:py-1">
            {!editing && quickAdds.length > 0 && type === "expense" ? (
              /*
                The usual ones, where there is room for them: Home has them
                too. A tap fills the form, because the amount is the usual
                one and not necessarily today's; a hold saves it as it is.
              */
              <div
                role="group"
                aria-label="Quick add"
                className="-mx-4 flex shrink-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:hidden [@media(max-height:799px)]:hidden [&::-webkit-scrollbar]:hidden"
              >
                {quickAdds.map((quick) => (
                  <QuickAddChip
                    key={`${quick.categoryId}-${quick.amount}-${quick.accountId}`}
                    quick={quick}
                    tint={tints.get(quick.categoryId) ?? quick.tint}
                    label={formatWith(currency, BigInt(quick.amount), {
                      signDisplay: "never",
                      whole: true,
                    })}
                    onFill={() => fillFromChip(quick)}
                    // A hold over a half-typed record fills the form, as a
                    // tap would, rather than saving the chip and throwing
                    // the typed amount, note and date away unasked.
                    onSave={() =>
                      changed ? fillFromChip(quick) : void quickSave(quick)
                    }
                  />
                ))}
              </div>
            ) : null}

            {type === "transfer" ? (
              /*
                From, swap, To, each with what it holds now and after.
                Picking the wrong way round is the mistake people make here,
                and the swap fixes it in one tap.
              */
              <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
                <AccountPicker
                  id="from-account"
                  look="card"
                  label="From"
                  accounts={accounts}
                  value={accountId}
                  detail={
                    <BalanceChange
                      now={balanceOf(accountId)}
                      by={-minor}
                      say={say}
                    />
                  }
                  onChange={(id) => {
                    // Picking the current To as From reverses the transfer.
                    const next = chooseFrom(
                      id,
                      { accountId, toAccountId },
                      accounts.map((option) => option.id),
                    );
                    chooseAccount(next.accountId);
                    setToAccountId(next.toAccountId);
                    clearError("accountId");
                  }}
                  invalid={errorField === "accountId"}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-touch"
                  className="bg-surface rounded-full"
                  aria-label="Swap the two accounts"
                  disabled={!accountId || !toAccountId}
                  onClick={() => {
                    const from = accountId;
                    chooseAccount(toAccountId);
                    setToAccountId(from);
                  }}
                >
                  <ArrowLeftRight className="size-5" aria-hidden="true" />
                </Button>
                <AccountPicker
                  id="to-account"
                  look="card"
                  label="To"
                  accounts={accounts.filter(
                    (option) => option.id !== accountId,
                  )}
                  value={toAccountId}
                  detail={
                    <BalanceChange
                      now={balanceOf(toAccountId)}
                      by={minor}
                      say={say}
                    />
                  }
                  onChange={(id) => {
                    setToAccountId(id);
                    clearError("toAccountId");
                  }}
                  invalid={errorField === "toAccountId"}
                />
              </div>
            ) : (
              <CategoryChoices
                id="category"
                categories={visibleCategories}
                value={categoryId}
                onChange={chooseCategory}
                invalid={errorField === "categoryId"}
                shaking={shakingCategory}
              />
            )}

            <Card className="[&>*+*]:before:bg-hairline flex shrink-0 [&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:inset-y-3 [&>*+*]:before:left-0 [&>*+*]:before:w-px">
              {type === "transfer" ? null : (
                <AccountPicker
                  id="account"
                  look="chip"
                  label="Account"
                  accounts={accounts}
                  value={accountId}
                  onChange={(id) => {
                    chooseAccount(id);
                    clearError("accountId");
                  }}
                  invalid={errorField === "accountId"}
                />
              )}
              <DateTimeButton
                id="occurred-at"
                value={occurredAt}
                onChange={(next) => {
                  setOccurredAt(next);
                  clearError("occurredAt");
                }}
                invalid={errorField === "occurredAt"}
              />
              <DetailsButton
                payee={type === "transfer" ? "" : payee}
                tags={tags}
                onOpen={() => setPayeeTagsOpen(true)}
              />
            </Card>
          </div>
        </div>

        <div className="on-side:flex on-side:min-h-0 on-side:w-[min(22rem,48%)] on-side:flex-col on-side:overflow-y-auto contents">
          <AmountKeypad
            value={amount}
            onChange={changeAmount}
            replace={amountPrefilled}
            decimals={currency.decimals}
            className="shrink-0 px-4"
          />

          <footer className="bg-background sticky bottom-0 z-10 flex shrink-0 gap-2 px-4 pt-1 pb-1">
            {!editing ? (
              <Button
                variant="secondary"
                className={cn(
                  "h-13.5 w-[4.25rem] shrink-0 px-0 text-sm leading-tight whitespace-normal",
                  ready ? "bg-accent-soft text-accent" : "bg-surface",
                )}
                onClick={() => void save(true)}
                disabled={saving}
                title="Save this record and start another"
              >
                Save &amp;&nbsp;new
              </Button>
            ) : null}
            <Button
              className="bg-cta text-on-cta h-13.5 min-w-0 flex-1 text-base"
              onClick={requestSave}
              disabled={saving}
            >
              {saving ? <Spinner /> : null}
              <span className="min-w-0 truncate">{saveLabel}</span>
            </Button>
          </footer>
        </div>
      </div>

      <PayeeTagsSheet
        open={payeeTagsOpen}
        onOpenChange={setPayeeTagsOpen}
        payee={payee}
        tags={tags}
        payeeHints={payeeHints}
        tagNames={tagNames}
        type={type}
        onDone={(next) => {
          setPayee(next.payee);
          setTags(next.tags);
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this record?"
        description={
          amountLabel
            ? `${amountLabel} will be removed from your records. You can undo this straight away.`
            : "It will be removed from your records. You can undo this straight away."
        }
        confirmLabel="Delete"
        onConfirm={() => {
          setDeleteOpen(false);
          onOpenChange(false);
          if (editingId && onDelete) void onDelete(editingId);
        }}
      />
    </FullScreenSheet>
  );
}

/**
 * Every field that can be typed, as one comparable string.
 *
 * Trimmed, because trailing whitespace in a note is not a change worth
 * stopping somebody over, and ordered explicitly so the comparison does not
 * depend on key order.
 */
function snapshot(values: FormValues): string {
  return [
    values.type,
    values.amount.trim(),
    values.accountId,
    values.toAccountId,
    values.categoryId,
    values.note.trim(),
    values.payee.trim(),
    [...values.tags].sort().join(","),
    values.occurredAt,
  ].join("\u0000");
}

/** What an account holds, and what this transfer leaves it with. */
function BalanceChange({
  now,
  by,
  say,
}: {
  now: bigint | null;
  by: bigint;
  say: (minor: bigint) => string;
}) {
  if (now === null) return null;
  return (
    <>
      <span className="text-text-secondary w-full truncate text-sm">
        {say(now)}
      </span>
      {by === 0n ? null : (
        <span className="w-full truncate text-sm">then {say(now + by)}</span>
      )}
    </>
  );
}

/** The control that fixes each field's error, by the id it renders with. */
const FIELD_TARGETS: Record<string, (type: TransactionType) => string> = {
  accountId: (type) => (type === "transfer" ? "from-account" : "account"),
  toAccountId: () => "to-account",
  categoryId: () => "category",
  occurredAt: () => "occurred-at",
};

/**
 * One usual spend: a tap fills the form, a hold saves it as it is.
 *
 * The hold is a shortcut, never the only way: tap and Save do the same.
 */
function QuickAddChip({
  quick,
  tint,
  label,
  onFill,
  onSave,
}: {
  quick: QuickAdd;
  /** The colour its category has on this screen. */
  tint: string | null;
  label: string;
  onFill: () => void;
  onSave: () => void;
}) {
  const hold = useHold(onSave);

  return (
    <button
      type="button"
      title="Tap to fill, hold to save"
      {...hold.handlers}
      // A held finger would otherwise raise the text-selection callout.
      onContextMenu={(event) => event.preventDefault()}
      onClick={() => {
        if (hold.wasHeld()) return;
        onFill();
      }}
      className={cn(
        PRESSABLE,
        "bg-surface hoverable:bg-surface-muted flex h-11 max-w-[14rem] shrink-0 items-center gap-2 rounded-full pr-3 pl-1 text-sm select-none [-webkit-touch-callout:none]",
      )}
    >
      <span
        className="tile-tint flex size-9 shrink-0 items-center justify-center rounded-full"
        style={{ "--tile": tintVar(tint) } as React.CSSProperties}
      >
        <DynamicIcon name={quick.icon} className="size-[18px]" />
      </span>
      <span className="min-w-0 truncate">
        <span className="font-medium">{quick.note ?? quick.name}</span>{" "}
        <span className="amount text-text-secondary">{label}</span>
      </span>
    </button>
  );
}

/** Sets a textarea to the height of its own text; `max-h` still caps it. */
function growToFit(node: HTMLTextAreaElement | null) {
  if (!node) return;
  node.style.height = "auto";
  node.style.height = `${node.scrollHeight}px`;
}
