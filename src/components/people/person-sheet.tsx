"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "@/components/icons";
import { FoldRow } from "@/components/shared/fold-row";
import { willLeave } from "@/lib/leaving";
import { toast } from "@/lib/toast";

import {
  deleteDebtMovement,
  loadPersonHistory,
  renamePerson,
  settleDebt,
} from "@/actions/people";
import {
  type AccountChoice,
  AccountSelect,
} from "@/components/shared/account-select";
import { useCurrency } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { AmountInput } from "@/components/shared/amount-input";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { FormError } from "@/components/ui/form-error";
import { minorToAmountText } from "@/lib/amount";
import { dateFormat } from "@/lib/date-format";
import type { DebtMovement, PersonBalance } from "@/lib/queries/people";

const KIND_LABEL: Record<DebtMovement["kind"], string> = {
  lent: "You lent",
  borrowed: "You borrowed",
  got_back: "Paid you back",
  paid_back: "You paid back",
};

/**
 * One person: what is owed either way, settling it, and every movement.
 *
 * Settling asks how much (all of it to start with) and through which
 * account; which way the money goes follows from who owes whom. A movement
 * entered by mistake can be taken back from the list.
 */
export function PersonSheet({
  open,
  onOpenChange,
  person,
  accounts,
  timeZone,
  onAddMore,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: PersonBalance | null;
  accounts: AccountChoice[];
  timeZone: string;
  /** Lend or borrow more with this person. */
  onAddMore: () => void;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const owed = person ? BigInt(person.owed) : 0n;
  const outstanding = owed < 0n ? -owed : owed;

  const [amount, setAmount] = React.useState("");
  const [accountId, setAccountId] = React.useState("");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // Each action's message beside its own control.
  const [error, setError] = React.useState<{
    on: "settle" | "rename" | "history";
    message: string;
  } | null>(null);
  const [movements, setMovements] = React.useState<DebtMovement[]>([]);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const personId = person?.id;
  const owedText = person?.owed;

  // The settle form starts from what is owed now, and starts again whenever
  // that changes: after a part settlement the field must not still say the
  // last amount, ready to be paid twice.
  React.useEffect(() => {
    if (!open || !person) return;
    setAmount(
      outstanding > 0n
        ? minorToAmountText(outstanding.toString(), currency.decimals)
        : "",
    );
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, personId, owedText]);

  React.useEffect(() => {
    if (!open || !person) return;
    setAccountId(accounts[0]?.id ?? "");
    setName(person.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, personId]);

  /** The newest page, or the next older one. */
  const loadHistory = React.useCallback(
    async (before?: { at: string; id: string }) => {
      if (!personId) return;
      setLoading(true);
      // A retry that works takes the last failure's message with it; a
      // settle or rename message is left alone.
      setError((current) => (current?.on === "history" ? null : current));
      try {
        const result = await loadPersonHistory({ personId, before });
        if (!result.ok) {
          setError({ on: "history", message: result.error });
          return;
        }
        setMovements((current) =>
          before
            ? [...current, ...result.data.movements]
            : result.data.movements,
        );
        setHasMore(result.data.hasMore);
      } catch {
        setError({
          on: "history",
          message: "Could not load their history. Check your connection.",
        });
      } finally {
        setLoading(false);
      }
    },
    [personId],
  );

  // Reloaded when what is owed changes too: a settlement or a deletion
  // changes the list.
  React.useEffect(() => {
    if (!open) return;
    void loadHistory();
  }, [open, loadHistory, owedText]);

  if (!person) return null;

  async function run(
    on: "settle" | "rename" | "delete",
    work: () => Promise<{ ok: boolean; error?: string }>,
    done: string,
  ) {
    setBusy(true);
    setError(null);
    try {
      const result = await work();
      if (!result.ok) {
        const message = result.error ?? "Could not do that.";
        // A failed delete has no field of its own: the toast says it.
        if (on !== "delete") setError({ on, message });
        toast.error(message);
        return;
      }
      // Emptied at once, so the old amount cannot be paid a second time
      // before the refresh brings what is left; the effect on what is owed
      // fills it in again.
      if (on === "settle") setAmount("");
      toast.success(done);
      router.refresh();
    } catch {
      const message = "Could not do that. Check your connection.";
      if (on !== "delete") setError({ on, message });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  const when = dateFormat({
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={person.name}
      description={
        owed > 0n
          ? "Owes you money"
          : owed < 0n
            ? "You owe them money"
            : "All settled"
      }
    >
      <SheetBody>
        <p className="font-extrabold text-3xl tracking-[-0.03em]">
          <span
            className={
              owed < 0n ? "text-expense" : owed > 0n ? "text-income" : undefined
            }
          >
            <Amount value={outstanding} whole />
          </span>
        </p>

        {owed !== 0n ? (
          <div className="space-y-3 rounded-control border p-3">
            <FormRow
              id="settle-amount"
              label={owed > 0n ? "They paid back" : "You paid back"}
              required
              error={error?.on === "settle" ? error.message : undefined}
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
            <AccountSelect
              id="settle-account"
              label={owed > 0n ? "Into" : "From"}
              accounts={accounts}
              value={accountId}
              onChange={setAccountId}
            />
            <Button
              size="touch"
              className="w-full"
              disabled={busy || amount.trim() === "" || accountId === ""}
              onClick={() =>
                void run(
                  "settle",
                  () => settleDebt({ personId: person.id, amount, accountId }),
                  owed > 0n
                    ? `Saved what ${person.name} paid back`
                    : `Saved what you paid ${person.name}`,
                )
              }
            >
              {busy ? <Spinner /> : null}
              Save payment
            </Button>
          </div>
        ) : null}

        <FormError>{error?.on === "history" ? error.message : null}</FormError>

        {movements.length > 0 ? (
          <section aria-label="History" className="space-y-2">
            <h3 className="text-text-secondary px-1 text-sm font-semibold">
              History
            </h3>
            <ul className="divide-hairline rounded-control divide-y border">
              {movements.map((movement) => (
                <FoldRow
                  key={movement.id}
                  ids={movement.id}
                  className="flex items-center gap-2 pl-3"
                >
                  <span className="min-w-0 flex-1 py-2">
                    <span className="block text-sm font-semibold">
                      {KIND_LABEL[movement.kind]}
                    </span>
                    <span className="text-text-secondary block truncate text-sm">
                      {when.format(new Date(movement.occurredAt))},{" "}
                      {movement.accountName}
                      {movement.note ? `, ${movement.note}` : ""}
                    </span>
                  </span>
                  <span className="amount shrink-0 text-sm font-semibold">
                    <Amount value={BigInt(movement.amount)} />
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-touch"
                    aria-label={`Delete: ${KIND_LABEL[movement.kind]}`}
                    disabled={busy}
                    onClick={() =>
                      void run(
                        "delete",
                        () => {
                          willLeave([movement.id]);
                          return deleteDebtMovement({ id: movement.id });
                        },
                        "Deleted",
                      )
                    }
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </FoldRow>
              ))}
            </ul>
            {hasMore ? (
              <Button
                variant="ghost"
                size="touch"
                className="w-full"
                disabled={loading}
                onClick={() => {
                  const last = movements.at(-1);
                  void loadHistory(
                    last ? { at: last.occurredAt, id: last.id } : undefined,
                  );
                }}
              >
                Show older
              </Button>
            ) : null}
          </section>
        ) : null}

        <FormRow
          id="person-name"
          label="Name"
          error={error?.on === "rename" ? error.message : undefined}
        >
          {(props) => (
            <div className="flex gap-2">
              <Input
                {...props}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <Button
                variant="outline"
                size="touch"
                disabled={busy || name.trim() === "" || name === person.name}
                onClick={() =>
                  void run(
                    "rename",
                    () => renamePerson({ id: person.id, name }),
                    "Name changed",
                  )
                }
              >
                Rename
              </Button>
            </div>
          )}
        </FormRow>
      </SheetBody>

      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          onClick={onAddMore}
        >
          <Plus className="size-4" aria-hidden="true" />
          Lend or borrow more
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
