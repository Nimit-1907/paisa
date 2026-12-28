"use client";

import { Plus } from "@/components/icons";

import { useTimeZone } from "@/components/profile-provider";
import { RecordRow } from "@/components/records/record-row";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { Amount } from "@/components/shared/amount";
import { ListCard } from "@/components/shared/surface";
import { nowLocal } from "@/lib/dates";
import type { QuickAdd } from "@/lib/queries/accounts";
import type { TransactionRow } from "@/lib/queries/transactions";
import { draftOf, logAgainDraft } from "@/lib/record-draft";

/** The last few records. A tap opens one to change it, delete included. */
export function HomeRecords({ rows }: { rows: TransactionRow[] }) {
  const sheet = useRecordSheet();
  const timeZone = useTimeZone();

  return (
    <ListCard>
      {rows.map((record) => {
        const edit = () => sheet.openEdit(draftOf(record, timeZone));
        return (
          <li key={record.id}>
            <RecordRow
              record={record}
              highlight={record.id === sheet.lastSavedId}
              onOpen={edit}
              onEdit={edit}
              onLogAgain={() =>
                sheet.openLogAgain(logAgainDraft(record, timeZone, new Date()))
              }
            />
          </li>
        );
      })}
    </ListCard>
  );
}

/** What this person buys over and over, one tap from a filled-in sheet. */
export function HomeQuickAdds({ quickAdds }: { quickAdds: QuickAdd[] }) {
  const sheet = useRecordSheet();
  const timeZone = useTimeZone();
  if (quickAdds.length === 0) return null;

  return (
    <ul aria-label="Add again" className="flex flex-wrap gap-2">
      {quickAdds.map((quick) => (
        <li key={`${quick.categoryId}-${quick.amount}-${quick.accountId}`}>
          <button
            type="button"
            disabled={!sheet.ready}
            onClick={() =>
              sheet.openLogAgain({
                id: quick.categoryId,
                type: "expense",
                amount: quick.amount,
                accountId: quick.accountId,
                toAccountId: null,
                categoryId: quick.categoryId,
                note: null,
                occurredAtLocal: nowLocal(timeZone),
              })
            }
            className="bg-surface pressable hoverable:bg-surface-muted flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold"
          >
            <Plus className="size-4" aria-hidden="true" />
            {quick.name}
            <span className="text-text-secondary">
              <Amount value={BigInt(quick.amount)} whole />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
