"use client";

import * as React from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Loader2,
  MessageSquare,
  Pencil,
  X,
} from "@/components/icons";
import { toast } from "@/lib/toast";

import {
  addSampleSms,
  approveSms,
  dismissSms,
  queueSharedSms,
  restoreSms,
} from "@/actions/sms";
import { useCurrency, useTimeZone } from "@/components/profile-provider";
import {
  AccountSelect,
  type AccountChoice,
} from "@/components/shared/account-select";
import { Amount } from "@/components/shared/amount";
import { AmountInput } from "@/components/shared/amount-input";
import type { CategoryOption } from "@/components/shared/entry-pickers";
import { EmptyState } from "@/components/shared/empty-state";
import { CategoryPicker } from "@/components/shared/picker-button";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { dateFormat } from "@/lib/date-format";
import { fromMinor } from "@/lib/money";
import type { SmsItem } from "@/lib/queries/sms";

/** Everything Approve needs, filled in from the SMS and what Paisa knows. */
type Draft = {
  type: "expense" | "income";
  amount: string;
  payee: string;
  accountId: string;
  categoryId: string;
};

/**
 * The account and category Paisa remembers are offered only while they can
 * still be picked: one archived since is asked for again.
 */
function draftOf(
  item: SmsItem,
  decimals: number,
  accounts: AccountChoice[],
  categories: CategoryOption[],
): Draft {
  const type = item.direction === "in" ? "income" : "expense";
  return {
    type,
    amount: item.amount ? plain(fromMinor(BigInt(item.amount), decimals)) : "",
    payee: item.payee ?? "",
    accountId:
      accounts.find((account) => account.id === item.accountId)?.id ?? "",
    categoryId:
      categories.find(
        (category) => category.id === item.categoryId && category.kind === type,
      )?.id ?? "",
  };
}

/** "450.00" as "450": the field shows the figure, not padding. */
function plain(text: string): string {
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

function complete(draft: Draft, item: SmsItem): boolean {
  return (
    item.direction !== null &&
    draft.amount !== "" &&
    draft.payee.trim() !== "" &&
    draft.accountId !== "" &&
    draft.categoryId !== ""
  );
}

/**
 * Bank SMS the phone forwarded, each as Paisa read it, with the message
 * itself underneath. Approve makes it a record; Dismiss drops it. One that
 * is missing something (who, the account, a category) opens to be filled
 * in first. Nothing is ever added without a tap here.
 */
export function ReviewScreen({
  items,
  accounts,
  categories,
}: {
  items: SmsItem[];
  accounts: AccountChoice[];
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const currency = useCurrency();
  const timeZone = useTimeZone();
  const [hidden, setHidden] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<SmsItem | null>(null);
  const [sampling, startSampling] = React.useTransition();
  const [pasting, setPasting] = React.useState(false);

  const day = React.useMemo(
    () => dateFormat({ timeZone, day: "numeric", month: "short" }),
    [timeZone],
  );
  const accountName = (item: SmsItem) =>
    accounts.find((account) => account.id === item.accountId)?.name ??
    (item.last4 ? `Account ····${item.last4}` : "No account yet");
  const categoryName = (id: string) =>
    categories.find((category) => category.id === id)?.name ??
    "No category yet";

  const shown = items.filter((item) => !hidden.has(item.id));

  function hide(id: string, on: boolean) {
    setHidden((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function approve(item: SmsItem, draft: Draft): Promise<boolean> {
    setBusy(item.id);
    hide(item.id, true);
    try {
      const result = await approveSms({ id: item.id, ...draft });
      if (!result.ok) {
        hide(item.id, false);
        toast.error(result.error);
        return false;
      }
      toast.success(`${draft.payee.trim()} added to your records`);
      router.refresh();
      return true;
    } catch {
      hide(item.id, false);
      toast.error("Could not add it. Check your connection.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function dismiss(item: SmsItem) {
    hide(item.id, true);
    try {
      const result = await dismissSms({ id: item.id });
      if (!result.ok) {
        hide(item.id, false);
        toast.error(result.error);
        return;
      }
      toast(`${item.payee ?? "Payment"} dismissed`, {
        duration: 5000,
        action: {
          label: "Undo",
          onClick: () => {
            void restore(item);
          },
        },
      });
      router.refresh();
    } catch {
      hide(item.id, false);
      toast.error("Could not dismiss it. Check your connection.");
    }
  }

  async function restore(item: SmsItem) {
    try {
      const restored = await restoreSms({ id: item.id });
      if (!restored.ok) {
        toast.error(restored.error);
        return;
      }
      hide(item.id, false);
      router.refresh();
    } catch {
      toast.error("Could not bring it back. Check your connection.");
    }
  }

  function addSample() {
    startSampling(async () => {
      try {
        const result = await addSampleSms();
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        router.refresh();
      } catch {
        toast.error("Could not add the sample. Check your connection.");
      }
    });
  }

  // Beside the list, not in it: approving the last one empties the list, and
  // if that save fails the sheet must still hold what was typed.
  const sheets = (
    <>
      <ReviewSheet
        key={editing?.id ?? "none"}
        item={editing}
        accounts={accounts}
        categories={categories}
        busy={busy !== null}
        onClose={() => setEditing(null)}
        onApprove={async (item, draft) => {
          if (await approve(item, draft)) setEditing(null);
        }}
      />
      <PasteSheet
        open={pasting}
        onOpenChange={setPasting}
        onAdded={() => router.refresh()}
      />
    </>
  );

  const list =
    shown.length === 0 ? (
      <>
        <EmptyState
          icon={MessageSquare}
          title="Nothing to review"
          description="Share a bank SMS to Paisa, or copy one and paste it here. Each waits for your OK before it becomes a record."
          action={
            <Button size="touch" onClick={() => setPasting(true)}>
              <Copy className="size-4" aria-hidden="true" />
              Paste an SMS
            </Button>
          }
        />
        <div className="flex flex-wrap justify-center gap-x-2">
          <Button asChild variant="ghost" size="touch">
            <Link href="/review/setup?from=review">How to add bank SMS</Link>
          </Button>
          <Button
            variant="ghost"
            size="touch"
            onClick={addSample}
            disabled={sampling}
          >
            Try a sample
          </Button>
        </div>
      </>
    ) : (
      <div className="space-y-2">
        <Button
          variant="secondary"
          size="touch"
          className="w-full"
          onClick={() => setPasting(true)}
        >
          <Copy className="size-4" aria-hidden="true" />
          Paste an SMS
        </Button>
        <ul className="space-y-2" aria-label="Payments to review">
          {shown.map((item) => {
            const draft = draftOf(
              item,
              currency.decimals,
              accounts,
              categories,
            );
            const ready = complete(draft, item);
            const amount = item.amount ? BigInt(item.amount) : null;
            return (
              <li key={item.id}>
                <ContextMenu>
                  <ContextMenuTrigger asChild>
                    <article
                      aria-label={item.payee ?? "Payment to fill in"}
                      className="panel rounded-card space-y-3 p-4"
                    >
                      <button
                        type="button"
                        onClick={() => setEditing(item)}
                        className="w-full space-y-1.5 text-left"
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span
                            className={
                              item.payee
                                ? "text-base font-extrabold"
                                : "text-warning text-base font-extrabold"
                            }
                          >
                            {item.payee ?? "Who was this?"}
                          </span>
                          {amount ? (
                            <span
                              className={
                                item.direction === "in"
                                  ? "text-income text-lg font-extrabold"
                                  : "text-lg font-extrabold"
                              }
                            >
                              {item.direction === "in" ? "+" : ""}
                              <Amount value={amount} />
                            </span>
                          ) : (
                            <span className="text-warning text-sm font-semibold">
                              No amount
                            </span>
                          )}
                        </span>
                        <span className="text-text-secondary block text-sm">
                          {categoryName(draft.categoryId)}, {accountName(item)},{" "}
                          {day.format(new Date(item.happenedAt))}
                        </span>
                        {item.duplicate ? (
                          <span className="text-warning block text-sm font-semibold">
                            Maybe already added: {item.duplicate.label},{" "}
                            {day.format(new Date(item.duplicate.at))}
                          </span>
                        ) : null}
                        <span className="text-text-secondary bg-surface rounded-control block px-3 py-2 text-sm leading-relaxed break-words">
                          “{item.body}”
                        </span>
                      </button>
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          size="touch"
                          className="flex-1"
                          disabled={busy === item.id}
                          onClick={() => void dismiss(item)}
                        >
                          <X className="size-4" aria-hidden="true" />
                          Dismiss
                        </Button>
                        {ready ? (
                          <Button
                            size="touch"
                            className="flex-1"
                            disabled={busy === item.id}
                            onClick={() => void approve(item, draft)}
                          >
                            {busy === item.id ? (
                              <Loader2
                                className="size-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Check className="size-4" aria-hidden="true" />
                            )}
                            Approve
                          </Button>
                        ) : (
                          <Button
                            size="touch"
                            className="flex-1"
                            onClick={() => setEditing(item)}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                            Fill in
                          </Button>
                        )}
                      </div>
                    </article>
                  </ContextMenuTrigger>
                  <ContextMenuContent>
                    {ready ? (
                      <ContextMenuItem
                        onSelect={() => void approve(item, draft)}
                      >
                        Approve
                      </ContextMenuItem>
                    ) : null}
                    <ContextMenuItem onSelect={() => setEditing(item)}>
                      {ready ? "Change before adding" : "Fill in"}
                    </ContextMenuItem>
                    <ContextMenuItem onSelect={() => void dismiss(item)}>
                      Dismiss
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap justify-center gap-x-4">
          <Button asChild variant="ghost" size="touch">
            <Link href="/review/setup?from=review">How to add bank SMS</Link>
          </Button>
        </div>
      </div>
    );

  return (
    <>
      {list}
      {sheets}
    </>
  );
}

/**
 * A bank SMS copied from Messages, pasted here: the way in on an iPhone,
 * which offers no web app in its share list, and on a computer.
 */
function PasteSheet({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: () => void;
}) {
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, startSaving] = React.useTransition();

  React.useEffect(() => {
    if (open) {
      setText("");
      setError(null);
    }
  }, [open]);

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Paste a bank SMS"
      description="Long-press the SMS in Messages, tap Copy, then paste it here"
    >
      <SheetBody>
        <FormRow
          id="sms-paste"
          label="The SMS"
          required
          error={error ?? undefined}
        >
          {(props) => (
            <textarea
              {...props}
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={5}
              maxLength={2000}
              placeholder="Rs.450.00 debited from A/c XX4821…"
              className="bg-surface rounded-control placeholder:text-text-secondary focus-visible:border-accent aria-invalid:border-expense block min-h-28 w-full resize-y border px-3 py-2.5 text-base"
            />
          )}
        </FormRow>
      </SheetBody>
      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button
          size="main"
          className="flex-1"
          disabled={saving || text.trim() === ""}
          onClick={() =>
            startSaving(async () => {
              setError(null);
              const result = await queueSharedSms({ text }).catch(() => null);
              if (!result) {
                setError("Could not add it. Check your connection.");
                return;
              }
              if (!result.ok) {
                setError(result.error);
                return;
              }
              toast.success(
                result.data.duplicate
                  ? "That SMS is already here"
                  : "Added for review",
              );
              onOpenChange(false);
              onAdded();
            })
          }
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          Add for review
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}

/** One payment, to check or fill in before it is added. */
function ReviewSheet({
  item,
  accounts,
  categories,
  busy,
  onClose,
  onApprove,
}: {
  item: SmsItem | null;
  accounts: AccountChoice[];
  categories: CategoryOption[];
  busy: boolean;
  onClose: () => void;
  onApprove: (item: SmsItem, draft: Draft) => Promise<void>;
}) {
  const currency = useCurrency();
  const [draft, setDraft] = React.useState<Draft | null>(
    item ? draftOf(item, currency.decimals, accounts, categories) : null,
  );

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  const kind = draft?.type === "income" ? "income" : "expense";
  const ready =
    draft !== null &&
    draft.amount !== "" &&
    draft.payee.trim() !== "" &&
    draft.accountId !== "" &&
    draft.categoryId !== "";

  return (
    <ResponsiveSheet
      open={item !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={item?.payee ? `Check ${item.payee}` : "Fill in this payment"}
      description="It becomes a record when you approve it"
    >
      {item && draft ? (
        <>
          <SheetBody>
            <SegmentedControl
              label="Which way"
              value={draft.type}
              onChange={(next) => {
                set("type", next);
                // A category of the other kind no longer fits.
                set("categoryId", "");
              }}
              options={[
                { value: "expense", label: "Spent" },
                { value: "income", label: "Received" },
              ]}
            />
            <FormRow id="sms-amount" label="Amount" required>
              {(props) => (
                <AmountInput
                  {...props}
                  value={draft.amount}
                  onChange={(next) => set("amount", next)}
                  placeholder="0"
                />
              )}
            </FormRow>
            <FormRow
              id="sms-payee"
              label={draft.type === "income" ? "From" : "Paid to"}
              required
            >
              {(props) => (
                <Input
                  {...props}
                  value={draft.payee}
                  onChange={(event) => set("payee", event.target.value)}
                  placeholder="The SMS does not say"
                  maxLength={80}
                  autoComplete="off"
                />
              )}
            </FormRow>
            <CategoryPicker
              id="sms-category"
              categories={categories.filter(
                (category) => category.kind === kind,
              )}
              value={draft.categoryId}
              onChange={(next) => set("categoryId", next)}
            />
            <AccountSelect
              id="sms-account"
              label={
                item.last4
                  ? `Account (····${item.last4} in the SMS)`
                  : "Account"
              }
              accounts={accounts}
              value={draft.accountId}
              onChange={(next) => set("accountId", next)}
            />
            {item.last4 &&
            !accounts.some((account) => account.id === item.accountId) ? (
              <p className="text-text-secondary text-sm">
                Paisa will remember this account for ····{item.last4} next time.
              </p>
            ) : null}
            <p className="text-text-secondary bg-surface rounded-control px-2.5 py-2 text-sm leading-relaxed break-words">
              “{item.body}”
            </p>
          </SheetBody>
          <SheetFooter>
            <Button
              variant="outline"
              size="main"
              className="flex-1"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              size="main"
              className="flex-1"
              disabled={!ready || busy}
              onClick={() => void onApprove(item, draft)}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="size-4" aria-hidden="true" />
              )}
              Approve
            </Button>
          </SheetFooter>
        </>
      ) : null}
    </ResponsiveSheet>
  );
}
