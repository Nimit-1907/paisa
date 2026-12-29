"use client";

import { CopyPlus, Pencil } from "@/components/icons";
import { useTimeZone } from "@/components/profile-provider";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { Amount } from "@/components/shared/amount";
import { ListRow } from "@/components/shared/list-row";
import { ListCard } from "@/components/shared/surface";
import { Tile } from "@/components/shared/tile";
import { instantToLocal } from "@/lib/dates";
import { dayName } from "@/lib/day-name";
import type { TransactionRow } from "@/lib/queries/transactions";
import { draftOf, logAgainDraft } from "@/lib/record-draft";

/**
 * The last few records under the day each was on, named the way the person
 * named them. A tap opens one to change it, delete included.
 */
export function HomeRecords({
  rows,
  today,
}: {
  /** Each with the colour its category has on this page. */
  rows: TransactionRow[];
  today: string;
}) {
  const sheet = useRecordSheet();
  const timeZone = useTimeZone();

  const days: { on: string; rows: TransactionRow[] }[] = [];
  for (const row of rows) {
    const on = instantToLocal(row.occurredAt, timeZone).slice(0, 10);
    const last = days.at(-1);
    if (last?.on === on) last.rows.push(row);
    else days.push({ on, rows: [row] });
  }

  return days.map((day) => (
    <div key={day.on}>
      <h3 className="text-text-secondary pt-2.5 pb-0.5 text-sm font-semibold">
        {dayName(day.on, today)}
      </h3>
      <ListCard>
        {day.rows.map((record) => {
          const edit = () => sheet.openEdit(draftOf(record, timeZone));
          const again = () =>
            sheet.openLogAgain(logAgainDraft(record, timeZone, new Date()));
          const transfer = record.type === "transfer";
          const label = record.note ?? record.payee;
          const category = record.categoryName ?? "No category";
          const actions = [
            { label: "Edit", icon: Pencil, onAction: edit },
            { label: "Log again", icon: CopyPlus, onAction: again },
          ];
          return (
            <li key={record.id}>
              <ListRow
                highlight={record.id === sheet.lastSavedId}
                onClick={edit}
                leading={
                  <Tile
                    tinted
                    size="lg"
                    tint={transfer ? null : record.categoryTint}
                    icon={transfer ? "ArrowLeftRight" : record.categoryIcon}
                  />
                }
                title={label ?? (transfer ? "Transfer" : category)}
                subtitle={
                  <span className="truncate">
                    {transfer
                      ? `${record.accountName} to ${record.toAccountName}`
                      : label
                        ? `${category}, ${record.accountName}`
                        : record.accountName}
                  </span>
                }
                trailing={
                  <span
                    className={
                      record.type === "income" ? "text-income" : undefined
                    }
                  >
                    {record.type === "income" ? "+" : ""}
                    <Amount value={BigInt(record.amount)} signDisplay="never" />
                  </span>
                }
                swipeRight={actions}
                menu={actions}
              />
            </li>
          );
        })}
      </ListCard>
    </div>
  ));
}
