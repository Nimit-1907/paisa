"use client";

import { RecordRow } from "@/components/records/record-row";
import { useRecordList } from "@/components/records/use-record-list";
import { FoldRow } from "@/components/shared/fold-row";
import { Card } from "@/components/shared/surface";
import { instantToLocal } from "@/lib/dates";
import { dayName } from "@/lib/day-name";
import type { TransactionRow } from "@/lib/queries/transactions";

/** The last few records under the day each was on. */
export function HomeRecords({
  rows,
  today,
}: {
  /** Each with the colour its category has on this page. */
  rows: TransactionRow[];
  today: string;
}) {
  const { shown, timeZone, rowProps, detail } = useRecordList(rows);

  const days: { on: string; rows: TransactionRow[] }[] = [];
  for (const row of shown) {
    const on = instantToLocal(row.occurredAt, timeZone).slice(0, 10);
    const last = days.at(-1);
    if (last?.on === on) last.rows.push(row);
    else days.push({ on, rows: [row] });
  }

  return (
    <>
      {shown.length > 0 ? (
        <Card className="row-edges px-4">
          {days.map((day) => (
            <FoldRow
              key={day.on}
              as="div"
              ids={day.rows.map((record) => record.id)}
            >
              <h3 className="text-text-secondary pt-3 pb-0.5 text-sm font-semibold">
                {dayName(day.on, today)}
              </h3>
              <ul className="divide-hairline divide-y">
                {day.rows.map((record) => (
                  <FoldRow key={record.id} ids={record.id}>
                    <RecordRow {...rowProps(record)} />
                  </FoldRow>
                ))}
              </ul>
            </FoldRow>
          ))}
        </Card>
      ) : null}
      {detail}
    </>
  );
}
