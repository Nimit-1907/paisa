"use client";

import * as React from "react";

import Link from "next/link";

import { countRecords } from "@/actions/transactions";
import { ChevronRight, MousePointerClick, X } from "@/components/icons";
import { WorthItToggle } from "@/components/records/worth-it-toggle";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { Pill } from "@/components/shared/pill";
import {
  ResponsiveSheet,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import { instantToLocal, localToday } from "@/lib/dates";
import { dayName } from "@/lib/day-name";
import type { TransactionRow } from "@/lib/queries/transactions";
import { recordName } from "@/lib/record-name";
import { REPEAT_LABELS } from "@/lib/schemas/transactions";
import { cn } from "@/lib/utils";

type Actions = {
  onEdit: () => void;
  onDelete: () => void;
  /** Every record of the same name: the search, already typed. */
  onAll: (name: string) => void;
};

/**
 * One record, opened. The same sheet from Home, from Activity and from search.
 *
 * Read rather than edited: everything here is a fact or a place to go next.
 * Its footer has the two things done to a record, and Edit is the wider one
 * because it is what people come for.
 */
export function RecordDetail({
  record,
  timeZone,
  onOpenChange,
  ...actions
}: Actions & {
  /** Null closes the sheet; the row that opened it may have been deleted. */
  record: TransactionRow | null;
  timeZone: string;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ResponsiveSheet
      open={record !== null}
      onOpenChange={onOpenChange}
      title={record ? recordName(record) : "Record"}
      description={record ? whenLine(record, timeZone) : "Record"}
      leading={record ? <RecordTile record={record} /> : null}
    >
      {record ? (
        <SheetBody className="pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-0">
          <RecordFacts key={record.id} record={record} {...actions} />
        </SheetBody>
      ) : null}
    </ResponsiveSheet>
  );
}

/**
 * The record beside the list on a wide screen, rather than in a dialog.
 *
 * A dialog on a 1,440px display covers the list it came from, so checking
 * three records meant open, close, open, close. Here the list stays put and
 * the panel shows whichever row was last tapped; that row is marked.
 */
export function RecordDetailPanel({
  record,
  timeZone,
  onClose,
  ...actions
}: Actions & {
  record: TransactionRow | null;
  timeZone: string;
  onClose: () => void;
}) {
  return (
    <aside aria-label="Record" className="border-l pl-7">
      {record ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <RecordTile record={record} />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl leading-tight font-extrabold tracking-[-0.01em] break-words">
                {recordName(record)}
              </h2>
              <p className="text-text-secondary text-sm">
                {whenLine(record, timeZone)}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon-touch"
              aria-label="Close"
              className="bg-surface"
              onClick={onClose}
            >
              <X className="size-5" aria-hidden="true" />
            </Button>
          </div>
          <RecordFacts key={record.id} record={record} {...actions} />
        </div>
      ) : (
        <EmptyState
          icon={MousePointerClick}
          title="Pick a record"
          description="Its details open here, beside the list."
        />
      )}
    </aside>
  );
}

function RecordTile({ record }: { record: TransactionRow }) {
  const transfer = record.type === "transfer";
  return (
    <Tile
      size="lg"
      tinted
      tint={transfer ? null : record.categoryTint}
      icon={transfer ? "ArrowLeftRight" : record.categoryIcon}
    />
  );
}

/** The amount, the facts, "Worth it?" on a spend, and the two actions. */
function RecordFacts({
  record,
  onEdit,
  onDelete,
  onAll,
}: Actions & { record: TransactionRow }) {
  const income = record.type === "income";
  const transfer = record.type === "transfer";
  const name = recordName(record);

  return (
    <div>
      <p
        className={cn(
          "text-[32px] leading-[1.2] font-semibold tracking-[-0.03em]",
          income && "text-income",
        )}
      >
        {income ? "+" : ""}
        {/* Always exact here. A list can trim ".00"; the place opened to
            check an amount cannot. */}
        <Amount
          value={BigInt(record.amount)}
          signDisplay="never"
          paise="show"
        />
      </p>

      <dl className="divide-hairline mt-3 divide-y border-y">
        {transfer ? (
          <Fact label="Moved">
            {record.accountName} to {record.toAccountName}
          </Fact>
        ) : (
          <>
            <Fact label="Category">{record.categoryName ?? "None"}</Fact>
            <Fact label="Account">{record.accountName}</Fact>
          </>
        )}
        {record.payee && record.payee !== name ? (
          <Fact label={income ? "From" : "Paid to"}>{record.payee}</Fact>
        ) : null}
        {record.tags.length > 0 ? (
          <Fact label="Tags">
            <span className="flex flex-wrap justify-end gap-1.5">
              {record.tags.map((tag) => (
                <Pill key={tag}>#{tag}</Pill>
              ))}
            </span>
          </Fact>
        ) : null}
        {record.recurringRuleId ? (
          <Fact label={`Repeats ${repeatWord(record.recurringFrequency)}`}>
            <Link
              href={`/recurring/${record.recurringRuleId}`}
              className="-my-1 flex min-h-11 items-center gap-1"
            >
              See the rule
              <ChevronRight
                className="text-text-secondary size-[18px]"
                aria-hidden="true"
              />
            </Link>
          </Fact>
        ) : null}
        {/* A transfer nobody named has nothing to look up. */}
        {name === "Transfer" ? null : (
          <EveryTime record={record} name={name} onAll={onAll} />
        )}
      </dl>

      {record.type === "expense" ? (
        <WorthItToggle
          recordId={record.id}
          value={record.worthIt}
          className="mt-3.5"
        />
      ) : null}

      <div className="mt-2.5 grid grid-cols-[1fr_1.6fr] gap-2.5">
        <Button variant="destructive" size="main" onClick={onDelete}>
          Delete
        </Button>
        <Button size="main" onClick={onEdit}>
          Edit
        </Button>
      </div>
    </div>
  );
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-1">
      <dt className="text-text-secondary shrink-0 text-base">{label}</dt>
      <dd className="min-w-0 text-right text-base font-semibold break-words">
        {children}
      </dd>
    </div>
  );
}

/**
 * "All 22 times ₹6,732", counted by the search a tap opens, so the number
 * here is the number there. The row is in its place from the start: a count
 * that arrived later would push the buttons out from under a thumb.
 */
function EveryTime({
  record,
  name,
  onAll,
}: {
  record: TransactionRow;
  name: string;
  onAll: (name: string) => void;
}) {
  const [found, setFound] = React.useState<{
    count: number;
    total: bigint;
  } | null>(null);
  const type = record.type;

  React.useEffect(() => {
    let current = true;
    countRecords({ term: name })
      .then((result) => {
        if (!current || !result.ok) return;
        setFound({
          count: result.data.count,
          total:
            type === "transfer"
              ? 0n
              : BigInt(
                  type === "income" ? result.data.income : result.data.expense,
                ),
        });
      })
      // A nicety: without it the row still leads to the search.
      .catch((thrown: unknown) => console.error("[records]", thrown));
    return () => {
      current = false;
    };
  }, [name, type]);

  if (found && found.count <= 1) return <Fact label="Recorded">Once</Fact>;

  return (
    <div className="min-h-12">
      <dt className="sr-only">Every time</dt>
      <dd>
        <button
          type="button"
          onClick={() => onAll(name)}
          className="hoverable:bg-surface flex min-h-12 w-full items-center justify-between gap-4 text-left text-base"
        >
          <span className="text-text-secondary">
            {found ? `All ${found.count} times` : "Every time"}
          </span>
          <span className="flex items-center gap-1 font-semibold">
            {found && found.total > 0n ? (
              <Amount value={found.total} signDisplay="never" whole />
            ) : null}
            <ChevronRight
              className="text-text-secondary size-[18px]"
              aria-hidden="true"
            />
          </span>
        </button>
      </dd>
    </div>
  );
}

/** "monthly", "weekly". */
function repeatWord(frequency: TransactionRow["recurringFrequency"]): string {
  return frequency ? REPEAT_LABELS[frequency].toLowerCase() : "on a schedule";
}

/** "Today, 4:30 pm" or "Mon 9 Nov 2025, 4:30 pm", where the user is. */
function whenLine(record: TransactionRow, timeZone: string): string {
  const day = instantToLocal(record.occurredAt, timeZone).slice(0, 10);
  const today = localToday(timeZone);
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(record.occurredAt));
  // "Yesterday" on the 1st of January needs no year.
  const name = dayName(day, today);
  const otherYear = day.slice(0, 4) !== today.slice(0, 4);
  const on = otherYear && /\d/.test(name) ? `${name} ${day.slice(0, 4)}` : name;
  return `${on}, ${time}`;
}
