"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { addBill, deleteBill, editBill } from "@/actions/groups";
import {
  type BillForm,
  billToForm,
  type KeptBill,
  newBill,
  resumeBill,
  takeBill,
} from "@/components/groups/bill-form";
import {
  PayerPanel,
  PeoplePanel,
  RecordsPanel,
  SplitPanel,
  toggled,
} from "@/components/groups/bill-panels";
import { PersonChoices } from "@/components/groups/person-choices";
import {
  dayOf,
  type MemberChoice,
  type Posting,
  who,
} from "@/components/groups/types";
import { useOneSave } from "@/components/groups/use-one-save";
import {
  ReceiptText,
  ChevronRight,
  Divide,
  type Icon,
  Wallet,
  X,
} from "@/components/icons";
import { useCurrency } from "@/components/profile-provider";
import { AmountDisplay } from "@/components/records/amount-field";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { AmountKeypad } from "@/components/shared/amount-keypad";
import { DateTimeButton } from "@/components/shared/date-picker";
import { DynamicIcon } from "@/components/shared/dynamic-icon";
import {
  EntryBody,
  EntryHead,
  EntryKeys,
  EntryLine,
  EntryMain,
  EntryNote,
  EntryRow,
  EntrySave,
  EntryScreen,
  ON_HERO,
} from "@/components/shared/entry-screen";
import { Initials } from "@/components/shared/initials";
import { Card } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import { closeThen } from "@/hooks/use-back-layer";
import { parseAmount } from "@/lib/amount";
import { billStatus, sameBill } from "@/lib/bill-status";
import { formatWith, fromMinor, tryToMinor } from "@/lib/money";
import { PRESSABLE, useShake } from "@/lib/motion";
import { rememberedCategory } from "@/lib/note-memory";
import type { GroupBill } from "@/lib/queries/groups";
import { MOST_PARTS } from "@/lib/schemas/groups";
import { divideBill, type SplitMode, splitOrder } from "@/lib/split";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** As many as fit on the screen to tap; more are one button. */
const FACES = 6;
/** Of those, how many letters that button shows. */
const STACK = 4;
const STATUS_ID = "bill-status";
/*
 * The toast of a bill closed by hand. Each is a new one: with a name of its
 * own, a toast still on its way out would take the next along.
 */
let keptToast: string | number | undefined;

const SPLIT_WORDS: Record<SplitMode, string> = {
  equal: "Equally",
  amounts: "By amount",
  parts: "By shares",
};

type Panel = "payer" | "people" | "split" | "records" | null;

/**
 * A group's bill, on the screen Add Record is on: how much and what for,
 * who it was for, then who paid, how it is split and the day.
 *
 * Everyone is in to begin with, so the usual bill is an amount and a name.
 *
 * When you paid it and the group is in your currency, it can go in your own
 * records too: your share as an expense in a category, the rest as money
 * lent from the account, so your spending and your balance both stay right.
 *
 * With `editing`, it is that bill again, split the way it was made, and
 * saving changes it: what it put in your records before is taken back and
 * posted as it now is. Closing keeps what was typed, as on Add Record.
 */
export function BillSheet({
  open,
  onOpenChange,
  group,
  members,
  today,
  posting,
  editing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: { id: string; name: string; bills: GroupBill[] };
  members: MemberChoice[];
  today: string;
  posting: Posting;
  /** A bill you may change. */
  editing?: GroupBill | null;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const { sheetData } = useRecordSheet();
  const me = members.find((member) => member.isMe);

  /** The account your last expense was paid from, or the first there is. */
  function usualAccount(): string {
    if (!posting.allowed) return "";
    const last = sheetData?.entryDefaults.lastAccounts.expense;
    const usual =
      posting.accounts.find((account) => account.id === last) ??
      posting.accounts[0];
    return usual?.id ?? "";
  }

  const [form, setForm] = React.useState<BillForm>(() =>
    newBill({ members, today, accountId: "" }),
  );
  const change = (next: Partial<BillForm>) =>
    setForm((now) => ({ ...now, ...next }));
  // The category came from the note, so another note may move it again.
  const [guessed, setGuessed] = React.useState(false);
  const [panel, setPanel] = React.useState<Panel>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<{
    message: string;
    field?: string;
  } | null>(null);
  const [shaking, shake] = useShake();
  /** What Save & new just saved: said under the amount, with its Undo. */
  const [sent, setSent] = React.useState<{
    id: string;
    form: BillForm;
    /** Why Undo did not work, with Undo still there to try again. */
    failed?: string;
  } | null>(null);
  const [undoing, setUndoing] = React.useState(false);

  const amountRef = React.useRef<HTMLInputElement>(null);
  const noteRef = React.useRef<HTMLTextAreaElement>(null);
  /** What it was opened with, to tell whether there is anything to keep. */
  const opened = React.useRef("");
  /**
   * The bill on the screen, new each time it opens and after Save & new. A
   * save can outlive its bill, and must not touch the next one.
   */
  const entry = React.useRef({});
  const savingRef = React.useRef(false);
  /** How many Save & new has saved. */
  const run = React.useRef(0);
  const openNow = React.useRef(open);
  openNow.current = open;
  const typedNow = React.useRef("");
  typedNow.current = form.amount || form.note.trim();
  // When it opens, and not when a refresh lands under what is being typed.
  React.useEffect(() => {
    if (!open) return;
    if (keptToast !== undefined) toast.dismiss(keptToast);
    entry.current = {};
    savingRef.current = false;
    setSaving(false);
    setPanel(null);
    setSent(null);
    setUndoing(false);
    setGuessed(false);

    const kept = takeBill(group.id, editing?.id ?? null);
    const start =
      kept?.form ??
      (editing
        ? billToForm(editing, currency.decimals, posting)
        : newBill({ members, today, accountId: usualAccount() }));
    setForm(start);
    setError(kept?.error ? { message: kept.error } : null);
    opened.current = kept?.opened ?? JSON.stringify(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { saveId, anyway } = useOneSave({
    open,
    error,
    setError,
    about: [form.amount, form.spentOn, form.note, form.paidBy],
  });

  const parsed = parseAmount(form.amount || "0", currency.decimals);
  const total = parsed.ok ? parsed.minor : 0n;
  const say = (minor: bigint) =>
    formatWith(currency, minor, { signDisplay: "never", paise: "trim" });

  const typed = new Map(
    Object.entries(form.typed).flatMap(([id, text]) => {
      const minor = tryToMinor(text, currency.decimals);
      return minor === null ? [] : [[id, minor] as const];
    }),
  );
  const parts = new Map(
    Object.entries(form.parts).map(([id, text]) => [id, wholeParts(text)]),
  );
  const { shares, left } = divideBill({
    mode: form.mode,
    ids: form.on,
    total,
    day: form.spentOn,
    typed,
    parts,
  });

  const iPaid = me !== undefined && form.paidBy === me.id;
  const myShare = shares.get(me?.id ?? "") ?? 0n;
  // What a bill put in somebody's records belongs to whoever added it.
  const canPost = posting.allowed && (!editing || editing.mine);
  const posts = iPaid && canPost && form.accountId !== "";
  const category = posting.categories.find(
    (option) => option.id === form.categoryId,
  );
  const account = posting.accounts.find(
    (option) => option.id === form.accountId,
  );
  // The one it was paid from has been archived since.
  const needsAccount = posts && !account;
  const needsCategory = posts && !category && (total === 0n || myShare > 0n);

  const same =
    editing || total === 0n
      ? null
      : sameBill(
          group.bills.map((bill) => ({
            id: bill.id,
            note: bill.note,
            amount: BigInt(bill.amount),
            spentOn: bill.spentOn,
          })),
          { amount: total, spentOn: form.spentOn },
        );
  // Asked already, whether this phone saw the other bill or the database did.
  const again = same !== null || anyway;

  const status = billStatus({
    amount: total,
    people: form.on.length,
    left,
    same: same && { note: same.note, day: dayOf(same.spentOn) },
    paid: iPaid ? total : 0n,
    share: myShare,
    format: say,
  });
  const problem =
    error?.message ??
    (form.amount && form.amount !== "." && !parsed.ok ? parsed.error : null);
  const told = !problem && sent !== null && form.amount === "";

  /** What is still missing, in the order the screen asks for it. */
  const missing: { label: string; fix: () => void } | null =
    total <= 0n
      ? {
          label: "Enter an amount",
          fix: () => {
            shake();
            amountRef.current?.focus();
          },
        }
      : form.on.length === 0
        ? {
            label: "Pick who it was for",
            fix: () => {
              if (members.length > FACES) setPanel("people");
            },
          }
        : left !== 0n
          ? { label: "Fix the split", fix: () => setPanel("split") }
          : form.note.trim() === ""
            ? {
                label: "Say what it was for",
                fix: () => noteRef.current?.focus(),
              }
            : needsAccount
              ? {
                  label: "Choose an account",
                  fix: () => setPanel("records"),
                }
              : needsCategory
                ? {
                    label: "Choose a category",
                    fix: () => setPanel("records"),
                  }
                : null;

  /** An error is about the bill as it was: it goes when that changes. */
  function edit(next: Partial<BillForm>) {
    change(next);
    setError(null);
  }

  /** The category a note had last time, until one is picked by hand. */
  function changeNote(note: string) {
    edit({ note });
    if (editing || (form.categoryId && !guessed)) return;
    const remembered = rememberedCategory(
      note,
      "expense",
      sheetData?.noteHints ?? [],
      posting.categories.map((option) => option.id),
    );
    change({ categoryId: remembered ?? "" });
    setGuessed(remembered !== null);
  }

  function offerBack(kept: KeptBill) {
    const shown = toast.warning(
      kept.error ? `Not saved: ${kept.form.note}` : "Your bill is kept",
      {
        // Somebody pressed Save on a failed one, so it stays until answered.
        ...(kept.error ? { duration: Infinity } : {}),
        action: {
          label: "Resume",
          onClick: () => {
            const went = resumeBill(group.id, kept);
            if (went === "away") router.push(`/groups/${group.id}`);
            // Another bill is open: this one is offered again.
            if (went === "busy") offerBack(kept);
          },
        },
      },
    );
    if (!kept.error) keptToast = shown;
  }

  function requestClose(next: boolean) {
    if (next) return onOpenChange(true);
    if (!saving && JSON.stringify(form) !== opened.current) {
      offerBack({
        form,
        editing: editing ?? null,
        opened: opened.current,
        error: null,
      });
    }
    onOpenChange(false);
  }

  async function save(another: boolean) {
    if (savingRef.current) return;
    if (missing) {
      missing.fix();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);

    const mine = entry.current;
    const started = opened.current;
    const onScreen = () => entry.current === mine && openNow.current;
    // The step back that closing takes would drop a refresh asked for first.
    const leave = () =>
      closeThen(
        () => {
          if (onScreen()) onOpenChange(false);
        },
        () => router.refresh(),
      );
    const fail = (message: string, field?: string) => {
      if (onScreen()) setError({ message, field });
      else
        offerBack({
          form,
          editing: editing ?? null,
          opened: started,
          error: message,
        });
    };

    const note = form.note.trim();
    const bill = {
      groupId: group.id,
      note,
      amount: form.amount,
      spentOn: form.spentOn,
      paidBy: form.paidBy,
      split: form.mode === "equal" ? ("equal" as const) : ("exact" as const),
      shares:
        form.mode === "equal"
          ? splitOrder(form.on, total, form.spentOn).map((id) => ({
              memberId: id,
            }))
          : [...shares].map(([id, share]) => ({
              memberId: id,
              amount: fromMinor(share, currency.decimals),
              ...(form.mode === "parts"
                ? { parts: parts.get(id) ?? 1 }
                : typed.has(id)
                  ? {}
                  : { filled: true }),
            })),
      accountId: posts ? form.accountId : undefined,
      categoryId: posts && myShare > 0n ? form.categoryId : undefined,
    };

    try {
      const result = editing
        ? await editBill({
            ...bill,
            billId: editing.id,
            version: editing.version,
          })
        : await addBill({
            ...bill,
            // Saved before in this run, the same again is a second one.
            saveId: saveId({ ...bill, run: run.current }),
            anyway: again,
          });
      if (!result.ok) {
        if (result.field === "stale") {
          // Theirs is the bill now: show it rather than write over it.
          toast.error(result.error);
          leave();
          return;
        }
        fail(
          result.field === "duplicate"
            ? "Somebody just added the same amount"
            : result.error,
          result.field,
        );
        return;
      }

      if (another && onScreen() && result.data) {
        router.refresh();
        // The run goes on: same day, same payer, same people.
        const next: BillForm = {
          ...form,
          amount: "",
          note: "",
          mode: "equal",
          typed: {},
          parts: {},
          categoryId: "",
        };
        entry.current = {};
        run.current += 1;
        setUndoing(false);
        setSent({ id: result.data.billId, form });
        setGuessed(false);
        setForm(next);
        opened.current = JSON.stringify(next);
        amountRef.current?.focus({ preventScroll: true });
        savingRef.current = false;
        setSaving(false);
        return;
      }
      toast.success(editing ? `${note} changed` : `${note} added`);
      leave();
    } catch {
      fail("Not saved. Check your connection");
    } finally {
      if (entry.current === mine) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  }

  /** Undo of Save & new: the bill goes, and what was typed comes back. */
  async function undoSent() {
    if (!sent || undoing) return;
    setUndoing(true);
    const mine = entry.current;
    const onScreen = () => entry.current === mine && openNow.current;
    const fail = (message: string) => {
      if (!onScreen()) toast.error(`${sent.form.note.trim()} is still there`);
      else if (typedNow.current) setError({ message });
      // Nothing typed since: the line still has the Undo.
      else setSent({ ...sent, failed: message });
    };
    try {
      const result = await deleteBill({ billId: sent.id, groupId: group.id });
      if (!result.ok) {
        fail(result.error);
        return;
      }
      router.refresh();
      if (!onScreen()) return;
      // Unless the next one is already being typed.
      if (!typedNow.current) setForm(sent.form);
      setSent(null);
    } catch {
      fail("Could not undo. Check your connection");
    } finally {
      if (entry.current === mine) setUndoing(false);
    }
  }

  const shareOf = (member: MemberChoice) =>
    !form.on.includes(member.id)
      ? "Out"
      : total > 0n
        ? say(shares.get(member.id) ?? 0n)
        : "In";
  const onNow = new Set(form.on);
  const payer = members.find((member) => member.id === form.paidBy);

  return (
    <EntryScreen
      open={open}
      onOpenChange={requestClose}
      title={editing ? "Change the bill" : "Add a bill"}
      initialFocus={editing ? undefined : amountRef}
      over={
        <>
          <PayerPanel
            open={panel === "payer"}
            onOpenChange={(next) => setPanel(next ? "payer" : null)}
            members={members}
            value={form.paidBy}
            onChange={(paidBy) => edit({ paidBy })}
          />
          <PeoplePanel
            open={panel === "people"}
            onOpenChange={(next) => setPanel(next ? "people" : null)}
            members={members}
            on={form.on}
            onChange={(on) => edit({ on })}
            detail={shareOf}
          />
          <SplitPanel
            open={panel === "split"}
            onOpenChange={(next) => setPanel(next ? "split" : null)}
            members={members}
            form={form}
            onChange={edit}
            onPeople={
              members.length > FACES ? () => setPanel("people") : undefined
            }
            shares={shares}
            say={say}
            line={
              total === 0n
                ? "No amount yet"
                : left === 0n
                  ? `Adds up to ${say(total)}`
                  : status.text
            }
            wrong={total > 0n && left !== 0n}
          />
          <RecordsPanel
            open={panel === "records"}
            onOpenChange={(next) => setPanel(next ? "records" : null)}
            posting={posting}
            form={form}
            onChange={(next) => {
              edit(next);
              if (next.categoryId) setGuessed(false);
            }}
            spent={myShare}
            lent={iPaid ? total - myShare : 0n}
            say={say}
          />
        </>
      }
    >
      <EntryMain>
        <EntryHead>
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
            <p className="min-w-0 truncate text-lg font-extrabold">
              {editing ? "Change the bill" : group.name}
            </p>
            {/* Keeps the name in the middle. */}
            <span aria-hidden="true" className="w-11" />
          </header>

          <AmountDisplay
            value={form.amount}
            onChange={(amount) => edit({ amount })}
            tone="neutral"
            layout="hero"
            keypad="none"
            onHero
            describedBy={STATUS_ID}
            invalid={error?.field === "amount"}
            shaking={shaking}
            inputRef={amountRef}
            onEnter={() => void save(false)}
          />

          <EntryLine
            id={STATUS_ID}
            text={
              told
                ? (sent.failed ?? `Saved ${sent.form.note.trim()}`)
                : (problem ?? status.text)
            }
            tone={problem ? "warning" : status.tone}
            alert={Boolean(problem)}
            undo={
              told
                ? { busy: undoing, onUndo: () => void undoSent() }
                : undefined
            }
          />

          <EntryNote
            id="bill-note"
            aria-label="What for"
            aria-required="true"
            inputRef={noteRef}
            value={form.note}
            onChange={changeNote}
            placeholder="What for?"
            maxLength={80}
          />
        </EntryHead>

        <EntryBody>
          {members.length > FACES ? (
            <Card className="on-side:flex-none flex shrink-0 grow items-center">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setPanel("people")}
                className={cn(
                  PRESSABLE,
                  "rounded-card flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left",
                )}
              >
                <span aria-hidden="true" className="flex -space-x-3">
                  {members
                    .filter((member) => onNow.has(member.id))
                    .slice(0, STACK)
                    .map((member) => (
                      <span
                        key={member.id}
                        className="ring-panel rounded-full ring-2"
                      >
                        <Initials name={member.name} />
                      </span>
                    ))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {form.on.length === members.length
                      ? `All ${members.length} people`
                      : `${form.on.length} of ${members.length} people`}
                  </span>
                  <span className="text-text-secondary block truncate text-sm">
                    {eachOf([...shares.values()], total, say)}
                  </span>
                </span>
                <ChevronRight
                  className="text-text-secondary size-4 shrink-0"
                  aria-hidden="true"
                />
              </button>
            </Card>
          ) : (
            <Card className="on-side:flex-none flex shrink-0 grow flex-col justify-center p-2 short:p-1">
              <PersonChoices
                label="Who it was for"
                members={members}
                on={onNow}
                onTap={(id) => edit({ on: toggled(form.on, id) })}
                detail={shareOf}
              />
            </Card>
          )}

          <EntryRow>
            <RowButton
              icon={Wallet}
              label={`${who(payer)} paid`}
              onClick={() => setPanel("payer")}
            />
            <RowButton
              icon={Divide}
              label={SPLIT_WORDS[form.mode]}
              onClick={() => setPanel("split")}
            />
            <DateTimeButton
              id="bill-on"
              dayOnly
              max={today}
              value={form.spentOn}
              onChange={(spentOn) => edit({ spentOn })}
              invalid={error?.field === "spentOn"}
            />
          </EntryRow>

          {iPaid && canPost && (posting.accounts.length > 0 || needsAccount) ? (
            <Card className="shrink-0">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setPanel("records")}
                className={cn(
                  PRESSABLE,
                  "rounded-card flex min-h-14 w-full items-center gap-3 px-4 py-1 text-left text-sm short:min-h-12",
                )}
              >
                {category && account ? (
                  <DynamicIcon
                    name={category.icon}
                    className="size-5 shrink-0"
                  />
                ) : (
                  <ReceiptText className="size-5 shrink-0" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {needsAccount
                      ? "Choose an account"
                      : !account
                        ? "Not in your records"
                        : needsCategory || !category
                          ? "Choose a category"
                          : category.name}
                  </span>
                  <span className="text-text-secondary block truncate">
                    {needsAccount
                      ? "The one it was paid from is archived"
                      : account
                        ? `Your share, from ${account.name}`
                        : "Only the group sees it"}
                  </span>
                </span>
                <ChevronRight
                  className="text-text-secondary size-4 shrink-0"
                  aria-hidden="true"
                />
              </button>
            </Card>
          ) : null}
        </EntryBody>
      </EntryMain>

      <EntryKeys>
        <AmountKeypad
          value={form.amount}
          onChange={(amount) => edit({ amount })}
          decimals={currency.decimals}
          className="shrink-0 px-4"
        />
        <EntrySave
          ready={!missing}
          saving={saving}
          onSave={() => void save(false)}
          onSaveNew={editing ? undefined : () => void save(true)}
        >
          {missing
            ? missing.label
            : editing
              ? "Save changes"
              : again
                ? "Add anyway"
                : "Add bill"}
        </EntrySave>
      </EntryKeys>
    </EntryScreen>
  );
}

/** One of the three buttons in the row: what it is now, in a word or two. */
function RowButton({
  icon: ButtonIcon,
  label,
  onClick,
}: {
  icon: Icon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className={cn(
        PRESSABLE,
        "hoverable:bg-surface first:rounded-l-card flex h-12 min-w-0 flex-auto items-center justify-center gap-2 px-2 text-sm font-semibold short:h-11",
      )}
    >
      <ButtonIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  );
}

/** "2" as 2; half typed or out of range, the nearest that can be saved. */
function wholeParts(text: string): number {
  const parts = /^\d+$/.test(text.trim()) ? Number(text.trim()) : 1;
  return Math.min(MOST_PARTS, Math.max(1, parts));
}

/** "₹600 each", or from the least to the most of them. */
function eachOf(
  shares: bigint[],
  total: bigint,
  say: (minor: bigint) => string,
): string {
  if (shares.length === 0 || total === 0n) return "Tap to choose";
  const least = shares.reduce((a, b) => (a < b ? a : b));
  const most = shares.reduce((a, b) => (a > b ? a : b));
  if (least === most) return `${say(least)} each`;
  // A paisa that would not divide is not a different share.
  if (most - least === 1n) return `About ${say(least)} each`;
  return `${say(least)} to ${say(most)}`;
}
