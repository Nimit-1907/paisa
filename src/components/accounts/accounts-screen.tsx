"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Pencil, Plus, Wallet } from "@/components/icons";
import { toast } from "@/lib/toast";

import { reorderAccounts } from "@/actions/accounts";
import { useAccountActions } from "@/components/accounts/account-actions";
import type { AccountView } from "@/components/accounts/types";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroStat } from "@/components/shared/hero-stat";
import { Fold } from "@/components/shared/fold";
import { ReorderButton } from "@/components/shared/heading-button";
import { ListRow, type RowAction } from "@/components/shared/list-row";
import { Section } from "@/components/shared/section";
import { FoldRow } from "@/components/shared/fold-row";
import { DragHandle, SortableList } from "@/components/shared/sortable-list";
import { ListCard } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import { ACCOUNT_TYPE_LABELS } from "@/lib/schemas/accounts";
import { nextDueDate } from "@/lib/card-due";
import { dateFormat } from "@/lib/date-format";
import { spendable } from "@/lib/spendable";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/shared/tile";
import { lazySheet } from "@/components/shared/lazy-sheet";

const AccountFormSheet = lazySheet(() =>
  import("@/components/accounts/account-form-sheet").then(
    (file) => file.AccountFormSheet,
  ),
);

/**
 * Accounts: what there is in all, then the accounts themselves, what you
 * have apart from what you owe. sort_order is one list across both, so
 * reordering shows them as one.
 */
export function AccountsScreen({
  accounts,
  invested,
  lentNet,
  today,
}: {
  accounts: AccountView[];
  /** Owed to you less what you owe people, minor units as text. */
  lentNet: string;
  /** Open investments at cost, minor units as text. */
  invested: string;
  /** Today where the user is, `yyyy-mm-dd`, for card due dates. */
  today: string;
}) {
  const router = useRouter();

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AccountView | undefined>();
  const [showNetWorth, setShowNetWorth] = React.useState(false);
  /** One list with handles while on; two cards with their totals while off. */
  const [reordering, setReordering] = React.useState(false);

  const active = accounts.filter((account) => !account.archived);
  const archived = accounts.filter((account) => account.archived);

  const { total, count: included } = spendable(accounts);

  function openAdd() {
    setEditing(undefined);
    setFormOpen(true);
  }

  function openEdit(account: AccountView) {
    setEditing(account);
    setFormOpen(true);
  }

  const { actionsFor, dialogs } = useAccountActions({ onEdit: openEdit });

  /** Saves a new order for the active accounts; archived keep the end. */
  async function reorder(ids: string[]) {
    const result = await reorderAccounts({
      ids: [...ids, ...archived.map((account) => account.id)],
    });

    // Thrown rather than toasted here: SortableList reports it through
    // onReorderError, so both failure paths end in one place.
    if (!result.ok) throw new Error(result.error);

    // Without this the props keep the old order, and the next drag would
    // send that stale sequence and undo this one.
    router.refresh();
  }

  const excluded = active.length - included;
  // Net worth: every active account, investments at cost, less what cards
  // and loans owe. Balance crosses the RSC boundary as text.
  const owes = (account: AccountView) =>
    account.type === "card" || account.type === "loan";
  const sum = (rows: AccountView[]) =>
    rows.reduce((total, account) => total + BigInt(account.balance), 0n);
  const holding = active.filter((account) => !owes(account));
  const owing = active.filter(owes);
  const inAccounts = sum(holding);
  const owed = sum(owing);
  const investedTotal = BigInt(invested);
  const people = BigInt(lentNet);
  const netWorth = inAccounts + investedTotal + owed + people;
  const shown = showNetWorth ? netWorth : total;
  // Worth a second figure whenever it says something the total does not.
  const netWorthDiffers =
    excluded > 0 || investedTotal !== 0n || people !== 0n || owing.length > 0;

  const row = (account: AccountView) => (
    <AccountRow
      account={account}
      today={today}
      actions={actionsFor(account)}
      onEdit={() => openEdit(account)}
    />
  );

  return (
    <div className="space-y-2">
      {/* Two figures, one at a time. "Total balance" is the accounts ticked
          into it; "Net worth" is everything, less what is owed. Both at
          once invites the question of which is the real one. */}
      <HeroStat
        label={showNetWorth ? "Net worth" : "Total balance"}
        value={<Amount value={shown} whole />}
        tone={shown < 0n ? "expense" : "default"}
        helper={
          showNetWorth
            ? "What you have, less what you owe"
            : `Across ${included} of ${active.length} ${
                active.length === 1 ? "account" : "accounts"
              }`
        }
      >
        {showNetWorth ? (
          <NetWorthParts
            accounts={inAccounts}
            invested={investedTotal}
            owed={owed}
            people={people}
          />
        ) : null}
        {netWorthDiffers ? (
          <Button
            variant="secondary"
            size="touch"
            className="mt-3 w-full sm:w-auto sm:px-6"
            aria-pressed={showNetWorth}
            onClick={() => setShowNetWorth((on) => !on)}
          >
            {showNetWorth ? "Show spendable" : "Show net worth"}
          </Button>
        ) : null}
      </HeroStat>

      {active.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No accounts yet"
          description="Add Cash, a bank account or a UPI wallet, then every record can move money between them."
          action={
            <Button size="touch" onClick={openAdd}>
              <Plus className="size-4" aria-hidden="true" />
              Add account
            </Button>
          }
        />
      ) : reordering ? (
        <Section
          title="Your accounts"
          trailing={<ReorderButton on onChange={setReordering} />}
        >
          <SortableList
            items={active}
            getId={(account) => account.id}
            onReorder={(ids) => reorder(ids)}
            onReorderError={(error) => {
              toast.error(
                error instanceof Error
                  ? error.message
                  : "Could not save the new order.",
              );
              router.refresh();
            }}
            className="panel rounded-card divide-hairline divide-y px-4"
            renderItem={(account, { handleProps, isDragging }) => (
              <div
                className={cn(
                  "bg-background flex min-h-14 items-center gap-2",
                  isDragging && "bg-surface-muted",
                )}
              >
                <DragHandle {...handleProps} />
                <Tile tint={account.tint} icon={account.icon} />
                <span className="truncate font-semibold">{account.name}</span>
              </div>
            )}
          />
        </Section>
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 items-start gap-2",
            owing.length > 0 && holding.length > 0 && "lg:grid-cols-2",
          )}
        >
          <Section
            title={holding.length > 0 ? "Money you have" : "Cards and loans"}
            label="Your accounts"
            trailing={
              active.length > 1 ? (
                <ReorderButton on={false} onChange={setReordering} />
              ) : null
            }
          >
            <ListCard>
              {(holding.length > 0 ? holding : owing).map((account) => (
                <FoldRow key={account.id} ids={account.id}>
                  {row(account)}
                </FoldRow>
              ))}
              {/* The list's own last row: adding sits where accounts are. */}
              <li>
                <button
                  type="button"
                  onClick={openAdd}
                  className="hoverable:bg-surface flex min-h-14 w-full items-center gap-3 font-semibold"
                >
                  <span className="bg-surface-muted rounded-control flex size-10 items-center justify-center">
                    <Plus className="size-5" aria-hidden="true" />
                  </span>
                  Add account
                </button>
              </li>
            </ListCard>
          </Section>

          {holding.length > 0 && owing.length > 0 ? (
            <Section
              title="Cards and loans"
              trailing={
                <span
                  className={cn(
                    "font-semibold",
                    owed < 0n ? "text-expense" : "text-text",
                  )}
                >
                  <Amount value={owed} whole />
                </span>
              }
            >
              <ListCard>
                {owing.map((account) => (
                  <FoldRow key={account.id} ids={account.id}>
                    {row(account)}
                  </FoldRow>
                ))}
              </ListCard>
            </Section>
          ) : null}
        </div>
      )}

      {archived.length > 0 ? (
        <Fold title="Archived" count={archived.length}>
          <ListCard>
            {archived.map((account) => (
              <FoldRow key={account.id} ids={account.id}>
                {row(account)}
              </FoldRow>
            ))}
          </ListCard>
        </Fold>
      ) : null}

      {dialogs}

      <AccountFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        account={editing}
      />
    </div>
  );
}

/**
 * Net worth's three parts, under the figure: accounts, investments at cost,
 * and what cards and loans owe.
 */
function NetWorthParts({
  accounts,
  invested,
  owed,
  people,
}: {
  accounts: bigint;
  invested: bigint;
  owed: bigint;
  /** Lent less borrowed. */
  people: bigint;
}) {
  const rows: { label: string; value: bigint; tint: string }[] = [
    { label: "Accounts", value: accounts, tint: "bg-income-soft" },
    {
      label: "Investments, at cost",
      value: invested,
      tint: "bg-surface-muted",
    },
    { label: "Cards and loans", value: owed, tint: "bg-expense-soft" },
  ];
  // Only once there is any: a fourth row of ₹0 for someone who has never
  // lent anything is noise.
  if (people !== 0n) {
    rows.push({
      label: "Lent and borrowed",
      value: people,
      tint: "bg-warning-soft",
    });
  }
  return (
    <dl className="mt-3 space-y-2 text-sm">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex items-center justify-between gap-3"
        >
          <dt className="text-text-secondary flex items-center gap-2">
            <span
              aria-hidden="true"
              className={cn("size-2.5 rounded-[3px] border", row.tint)}
            />
            {row.label}
          </dt>
          <dd
            className={cn(
              "amount font-semibold",
              row.value < 0n ? "text-expense" : "text-text",
            )}
          >
            <Amount value={row.value} whole />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function AccountRow({
  account,
  today,
  actions,
  onEdit,
}: {
  account: AccountView;
  today: string;
  actions: RowAction[];
  onEdit: () => void;
}) {
  const balance = BigInt(account.balance);

  // The type is left out when the name already says it: an account called
  // "Cash" of type Cash would otherwise read "Cash" twice.
  const typeLabel = ACCOUNT_TYPE_LABELS[account.type];
  // A card with a limit or a due day already reads as a card.
  const cardLine =
    account.type === "card" && (account.creditLimit || account.dueDay);
  const facts: React.ReactNode[] = [];
  if (account.type === "card" && account.creditLimit) {
    facts.push(
      <>
        <Amount value={balance < 0n ? -balance : 0n} whole /> of{" "}
        <Amount value={BigInt(account.creditLimit)} whole />
      </>,
    );
  }
  if (account.type === "card" && account.dueDay) {
    facts.push(
      `due\u00a0${shortDay(nextDueDate(account.dueDay, today)).replace(" ", "\u00a0")}`,
    );
  }
  if (
    !cardLine &&
    typeLabel.toLowerCase() !== account.name.trim().toLowerCase()
  ) {
    facts.push(typeLabel);
  }
  if (!account.archived && !account.includeInTotal) facts.push("not in total");

  return (
    <ListRow
      wrap
      wrapSubtitle
      href={`/accounts/${account.id}`}
      leading={<Tile tint={account.tint} icon={account.icon} />}
      title={account.name}
      subtitle={
        facts.length > 0
          ? facts.map((fact, index) => (
              <React.Fragment key={index}>
                {index > 0 ? ", " : null}
                {fact}
              </React.Fragment>
            ))
          : undefined
      }
      trailing={
        <span className={balance < 0n ? "text-expense" : undefined}>
          <Amount value={balance} />
        </span>
      }
      swipeRight={{ label: "Edit", icon: Pencil, onAction: onEdit }}
      swipeLeft={actions.find((action) => action.tone === "destructive")}
      menu={actions}
    />
  );
}

/** "2 Jan". */
function shortDay(day: string): string {
  return SHORT_DAY.format(new Date(`${day}T00:00:00Z`));
}

const SHORT_DAY = dateFormat({
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});
