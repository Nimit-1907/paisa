"use client";

import {
  Check,
  CheckSquare,
  Pencil,
  Repeat,
  ThumbsDown,
  Trash2,
} from "@/components/icons";

import { Amount } from "@/components/shared/amount";
import { ListRow } from "@/components/shared/list-row";
import { Tile } from "@/components/shared/tile";
import type { TransactionRow } from "@/lib/queries/transactions";
import { recordName } from "@/lib/record-name";
import { cn } from "@/lib/utils";

/**
 * One record, the same on Home, on Activity and in search.
 *
 * What it was comes first, in the words its owner typed; its category and
 * account are the quiet line under it. Spending has no sign and no colour,
 * because it is the ordinary case: money in is green with a plus, and a
 * transfer, which is neither, is grey.
 *
 * Edit and Delete are on a swipe, in the right-click menu, and in the sheet a
 * tap opens. Held under a finger it starts picking several.
 */
export function RecordRow({
  record,
  when,
  account,
  term,
  pending = false,
  highlight = false,
  selected = false,
  selecting = false,
  picked = false,
  inset = false,
  onOpen,
  onEdit,
  onDelete,
  onSelect,
}: {
  record: TransactionRow;
  /** Its day, where the list around it does not already say. */
  when?: string;
  /**
   * The account whose page this is. Its name is not repeated on every row,
   * and a transfer into it is money in.
   */
  account?: string;
  /** A searched word, marked where it is found. */
  term?: string;
  /** True while the row is still being saved. */
  pending?: boolean;
  /** Briefly tinted: this is the row that was just saved. */
  highlight?: boolean;
  /** Shown in the detail pane beside the list, on a wide screen. */
  selected?: boolean;
  /** Picking several: a tap picks this one, and its own actions step aside. */
  selecting?: boolean;
  picked?: boolean;
  /** Side room on a wide screen, for a list with the open record beside it. */
  inset?: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Starts a selection with this record in it. */
  onSelect?: () => void;
}) {
  const transfer = record.type === "transfer";
  const income =
    record.type === "income" || (transfer && record.toAccountId === account);
  const name = recordName(record);
  const category = record.categoryName ?? "No category";
  const under = [
    name === category ? null : category,
    account ? null : record.accountName,
  ]
    .filter(Boolean)
    .join(", ");

  // Activity has the date beside every row, so its tiles give up a little.
  const tile = inset ? "size-9" : "size-10";

  const edit = { label: "Edit", icon: Pencil, onAction: onEdit };
  const remove = {
    label: "Delete",
    icon: Trash2,
    tone: "destructive" as const,
    onAction: onDelete,
  };

  return (
    <ListRow
      wrap
      dense
      inset={inset}
      pending={pending}
      highlight={highlight}
      selected={selected || (selecting && picked)}
      pressed={selecting ? picked : undefined}
      onClick={onOpen}
      onHold={selecting ? undefined : onSelect}
      leading={
        selecting && picked ? (
          <span
            aria-hidden="true"
            className={cn(
              "bg-accent text-on-accent rounded-control flex items-center justify-center",
              tile,
            )}
          >
            <Check className="size-5" />
          </span>
        ) : (
          <Tile
            className={tile}
            tinted
            tint={transfer ? null : record.categoryTint}
            icon={transfer ? "ArrowLeftRight" : record.categoryIcon}
          />
        )
      }
      title={<Marked text={name} term={term} />}
      titleBadge={
        <>
          {record.recurringRuleId ? (
            <Repeat
              className="text-text-secondary size-[15px] shrink-0"
              role="img"
              aria-label="Repeats"
            />
          ) : null}
          {record.worthIt === false ? (
            <ThumbsDown
              className="text-expense size-[15px] shrink-0"
              role="img"
              aria-label="Regretted"
            />
          ) : null}
        </>
      }
      subtitle={
        transfer && account ? (
          <span className="truncate">
            {when ? `${when}, ` : ""}
            {income
              ? `from ${record.accountName}`
              : `to ${record.toAccountName ?? ""}`}
          </span>
        ) : transfer ? (
          // Each account gives up its end, so where the money went is never
          // the part that is cut.
          <span className="flex min-w-0 whitespace-pre">
            {when ? <span className="shrink-0">{when}, </span> : null}
            <span className="truncate">
              <Marked text={record.accountName} term={term} />
            </span>
            <span className="shrink-0"> to </span>
            <span className="truncate">
              <Marked text={record.toAccountName ?? ""} term={term} />
            </span>
          </span>
        ) : (
          <span className="truncate">
            {[when, under].filter(Boolean).length === 2 ? `${when}, ` : when}
            <Marked text={under} term={term} />
          </span>
        )
      }
      trailing={
        <span
          className={cn(
            income && "text-income",
            transfer && !income && "text-text-secondary",
          )}
        >
          {income ? "+" : ""}
          <Amount value={BigInt(record.amount)} signDisplay="never" />
        </span>
      }
      swipeLeft={selecting ? undefined : remove}
      swipeRight={selecting ? undefined : edit}
      menu={
        selecting
          ? undefined
          : [
              edit,
              ...(onSelect
                ? [{ label: "Select", icon: CheckSquare, onAction: onSelect }]
                : []),
              remove,
            ]
      }
    />
  );
}

/** Text with the searched word marked, where it has it. */
function Marked({ text, term }: { text: string; term?: string }) {
  const at = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (!term || at === -1) return text;
  const end = at + term.length;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-accent-soft text-accent rounded-[4px]">
        {text.slice(at, end)}
      </mark>
      {text.slice(end)}
    </>
  );
}
