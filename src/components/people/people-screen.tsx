"use client";

import * as React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  HandCoins,
  Plus,
} from "@/components/icons";

import {
  type AccountChoice,
  DebtEntrySheet,
} from "@/components/people/debt-entry-sheet";
import { PersonSheet } from "@/components/people/person-sheet";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";
import { ListRow } from "@/components/shared/list-row";
import { SectionHeader } from "@/components/shared/section-header";
import { ListCard } from "@/components/shared/surface";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import { dateFormat } from "@/lib/date-format";
import type { PersonBalance } from "@/lib/queries/people";

const DUE = dateFormat({ timeZone: "UTC", day: "numeric", month: "short" });

/**
 * Lent and borrowed: who owes you, whom you owe, and what is settled.
 *
 * Its own screen rather than a fourth kind of record: lending is not
 * spending, so it stays out of every spending total, while the money it
 * moves still shows in the account it went through.
 */
export function PeopleScreen({
  people,
  accounts,
  today,
  timeZone,
}: {
  people: PersonBalance[];
  accounts: AccountChoice[];
  today: string;
  timeZone: string;
}) {
  const [entryOpen, setEntryOpen] = React.useState(false);
  const [preset, setPreset] = React.useState<
    { personName: string; direction: "lent" | "borrowed" } | undefined
  >();
  const [openId, setOpenId] = React.useState<string | null>(null);

  const open = people.filter((person) => BigInt(person.owed) !== 0n);
  const settled = people.filter((person) => BigInt(person.owed) === 0n);
  const owedToYou = open.reduce(
    (sum, person) =>
      BigInt(person.owed) > 0n ? sum + BigInt(person.owed) : sum,
    0n,
  );
  const youOwe = open.reduce(
    (sum, person) =>
      BigInt(person.owed) < 0n ? sum - BigInt(person.owed) : sum,
    0n,
  );
  const net = owedToYou - youOwe;
  const current = people.find((person) => person.id === openId) ?? null;

  function addNew() {
    setPreset(undefined);
    setEntryOpen(true);
  }

  const entry = (
    <DebtEntrySheet
      open={entryOpen}
      onOpenChange={setEntryOpen}
      people={people.map((person) => ({ id: person.id, name: person.name }))}
      accounts={accounts}
      today={today}
      preset={preset}
    />
  );

  if (people.length === 0) {
    return (
      <>
        <EmptyState
          icon={HandCoins}
          title="No money lent or borrowed"
          description="Lent a friend ₹1,200 for the trip? Note it here, and settle it when they pay you back."
          action={
            <Button size="touch" onClick={addNew}>
              <Plus className="size-4" aria-hidden="true" />
              Add money lent or borrowed
            </Button>
          }
        />
        {entry}
      </>
    );
  }

  function row(person: PersonBalance) {
    const owed = BigInt(person.owed);
    const due =
      person.dueOn && owed !== 0n
        ? ` · due ${DUE.format(new Date(`${person.dueOn}T00:00:00Z`))}`
        : "";
    return (
      <li key={person.id}>
        <ListRow
          onClick={() => setOpenId(person.id)}
          leading={
            <Tile
              tint={owed > 0n ? "mint" : owed < 0n ? "rose" : "neutral"}
              icon="HandCoins"
              size="md"
            />
          }
          title={person.name}
          subtitle={
            owed > 0n
              ? `Owes you${due}`
              : owed < 0n
                ? `You owe${due}`
                : "Settled"
          }
          trailing={
            <span
              className={
                owed > 0n
                  ? "text-income text-sm font-semibold"
                  : owed < 0n
                    ? "text-expense text-sm font-semibold"
                    : "text-text-secondary text-sm"
              }
            >
              <Amount value={owed < 0n ? -owed : owed} />
            </span>
          }
        />
      </li>
    );
  }

  return (
    <div className="space-y-6">
      <HeroStat
        label={net >= 0n ? "Owed to you, all told" : "You owe, all told"}
        value={
          <span className={net < 0n ? "text-expense" : undefined}>
            <Amount value={net < 0n ? -net : net} whole />
          </span>
        }
        split={
          <>
            <HeroSplit
              tint="bg-income-soft"
              icon={<ArrowDownLeft className="size-3.5" />}
              label="Owed to you"
              value={
                <span className="text-income">
                  <Amount value={owedToYou} whole />
                </span>
              }
            />
            <HeroSplit
              tint="bg-expense-soft"
              icon={<ArrowUpRight className="size-3.5" />}
              label="You owe"
              value={
                <span className="text-expense">
                  <Amount value={youOwe} whole />
                </span>
              }
            />
          </>
        }
      />

      <section className="space-y-1.5">
        <SectionHeader
          className="min-h-11 items-center px-1"
          title="Open"
          count={open.length}
          trailing={
            <Button
              variant="ghost"
              size="touch"
              className="px-3"
              onClick={addNew}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add
            </Button>
          }
        />
        {open.length > 0 ? (
          <ListCard>{open.map(row)}</ListCard>
        ) : (
          <p className="text-text-secondary px-1 text-sm">
            Nothing owed either way.
          </p>
        )}
      </section>

      {settled.length > 0 ? (
        <section className="space-y-1.5">
          <SectionHeader
            className="px-1"
            title="Settled"
            count={settled.length}
          />
          <ListCard>{settled.map(row)}</ListCard>
        </section>
      ) : null}

      {/* Keyed by person: each one starts with an empty history of their
          own, and a late answer for someone else lands on a sheet that is
          gone. */}
      <PersonSheet
        key={current?.id ?? "none"}
        open={current !== null}
        onOpenChange={(next) => {
          if (!next) setOpenId(null);
        }}
        person={current}
        accounts={accounts}
        timeZone={timeZone}
        onAddMore={() => {
          if (!current) return;
          setPreset({
            personName: current.name,
            direction: BigInt(current.owed) < 0n ? "borrowed" : "lent",
          });
          setOpenId(null);
          setEntryOpen(true);
        }}
      />
      {entry}
    </div>
  );
}
