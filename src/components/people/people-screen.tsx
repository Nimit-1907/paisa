"use client";

import * as React from "react";
import { HandCoins, Plus } from "@/components/icons";

import type { AccountChoice } from "@/components/people/debt-entry-sheet";
import { Amount } from "@/components/shared/amount";
import { EmptyNote, EmptyState } from "@/components/shared/empty-state";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";
import { ListRow } from "@/components/shared/list-row";
import { HeadingButton } from "@/components/shared/heading-button";
import { Initials } from "@/components/shared/initials";
import { Section } from "@/components/shared/section";
import { ListCard } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import { dateFormat } from "@/lib/date-format";
import type { PersonBalance } from "@/lib/queries/people";
import { lazySheet } from "@/components/shared/lazy-sheet";

const DebtEntrySheet = lazySheet(() =>
  import("@/components/people/debt-entry-sheet").then(
    (file) => file.DebtEntrySheet,
  ),
);
const PersonSheet = lazySheet(() =>
  import("@/components/people/person-sheet").then((file) => file.PersonSheet),
);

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
    const day = person.dueOn
      ? DUE.format(new Date(`${person.dueOn}T00:00:00Z`)).replace(" ", "\u00a0")
      : "";
    const late = person.dueOn !== null && person.dueOn < today;
    const due = !day ? null : late ? (
      <>
        , <span className="text-expense font-semibold">late since {day}</span>
      </>
    ) : (
      `, due ${day}`
    );
    return (
      <li key={person.id}>
        <ListRow
          wrapSubtitle
          onClick={() => setOpenId(person.id)}
          leading={<Initials name={person.name} />}
          title={person.name}
          subtitle={
            owed > 0n ? (
              <>Owes you{due}</>
            ) : owed < 0n ? (
              <>You owe{due}</>
            ) : (
              "Settled"
            )
          }
          trailing={
            <span
              className={
                owed > 0n
                  ? "text-income"
                  : owed < 0n
                    ? "text-expense"
                    : "text-text-secondary"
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
    <div className="space-y-2">
      <HeroStat
        label={
          net > 0n
            ? "owed to you in all"
            : net < 0n
              ? "you owe in all"
              : "owed either way"
        }
        value={<Amount value={net < 0n ? -net : net} whole />}
        tone={net < 0n ? "expense" : "default"}
        split={
          <>
            <HeroSplit
              label="Owed to you"
              value={
                <span className={owedToYou > 0n ? "text-income" : undefined}>
                  <Amount value={owedToYou} whole />
                </span>
              }
            />
            <HeroSplit
              label="You owe"
              value={
                <span className={youOwe > 0n ? "text-expense" : undefined}>
                  <Amount value={youOwe} whole />
                </span>
              }
            />
          </>
        }
      />

      <Section
        title="Open"
        count={open.length}
        trailing={
          <HeadingButton icon={Plus} onClick={addNew}>
            Add
          </HeadingButton>
        }
      >
        {open.length > 0 ? (
          <ListCard>{open.map(row)}</ListCard>
        ) : (
          <EmptyNote>Nothing owed either way.</EmptyNote>
        )}
      </Section>

      {settled.length > 0 ? (
        <Section title="Settled" count={settled.length}>
          <ListCard>{settled.map(row)}</ListCard>
        </Section>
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
