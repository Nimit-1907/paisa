"use client";

import { RecordRow } from "@/components/records/record-row";
import { useRecordList } from "@/components/records/use-record-list";
import { Section } from "@/components/shared/section";
import { FoldRow } from "@/components/shared/fold-row";
import { ListCard } from "@/components/shared/surface";
import { dateFormat } from "@/lib/date-format";
import type { TransactionRow } from "@/lib/queries/transactions";

/** An account's records, a card for each month, newest first. */
export function AccountRecords({
  accountId,
  rows,
}: {
  accountId: string;
  rows: TransactionRow[];
}) {
  const { shown, timeZone, rowProps, detail } = useRecordList(rows);

  const monthOf = dateFormat({ month: "long", year: "numeric", timeZone });
  const dayOf = dateFormat({ day: "numeric", month: "short", timeZone });

  const months: { label: string; rows: TransactionRow[] }[] = [];
  for (const row of shown) {
    const label = monthOf.format(new Date(row.occurredAt));
    const last = months.at(-1);
    if (last?.label === label) last.rows.push(row);
    else months.push({ label, rows: [row] });
  }

  return (
    <>
      {months.map((month) => (
        <Section key={month.label} title={month.label}>
          <ListCard>
            {month.rows.map((record) => (
              <FoldRow key={record.id} ids={record.id}>
                <RecordRow
                  {...rowProps(record)}
                  account={accountId}
                  when={dayOf.format(new Date(record.occurredAt))}
                />
              </FoldRow>
            ))}
          </ListCard>
        </Section>
      ))}
      {detail}
    </>
  );
}
