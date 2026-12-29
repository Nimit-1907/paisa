"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { useTimeZone } from "@/components/profile-provider";
import { RecordDetail } from "@/components/records/record-detail";
import { RecordRow } from "@/components/records/record-row";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { ListCard } from "@/components/shared/surface";
import { BackLayers } from "@/hooks/use-back-layer";
import { useRemoveRecords } from "@/hooks/use-remove-records";
import { instantToLocal } from "@/lib/dates";
import { dayName } from "@/lib/day-name";
import type { TransactionRow } from "@/lib/queries/transactions";
import { draftOf } from "@/lib/record-draft";

/**
 * The last few records under the day each was on. The rows, and the sheet a
 * tap opens, are Activity's own.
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
  const router = useRouter();
  const timeZone = useTimeZone();
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [gone, setGone] = React.useState<string[]>([]);

  const remove = useRemoveRecords<TransactionRow>({
    onGone: (records) =>
      setGone((ids) => [...ids, ...records.map((record) => record.id)]),
    onBack: (records) =>
      setGone((ids) =>
        ids.filter((id) => !records.some((record) => record.id === id)),
      ),
  });

  const shown = rows.filter((row) => !gone.includes(row.id));
  const open = shown.find((row) => row.id === openId) ?? null;
  const edit = (record: TransactionRow) => {
    setOpenId(null);
    sheet.openEdit(draftOf(record, timeZone));
  };

  const days: { on: string; rows: TransactionRow[] }[] = [];
  for (const row of shown) {
    const on = instantToLocal(row.occurredAt, timeZone).slice(0, 10);
    const last = days.at(-1);
    if (last?.on === on) last.rows.push(row);
    else days.push({ on, rows: [row] });
  }

  return (
    <BackLayers.Provider value={true}>
      {shown.length > 0 ? (
        <div className="panel rounded-card px-4 pb-1">
          {days.map((day) => (
            <div key={day.on}>
              <h3 className="text-text-secondary pt-3 pb-0.5 text-sm font-semibold">
                {dayName(day.on, today)}
              </h3>
              <ListCard>
                {day.rows.map((record) => (
                  <li key={record.id}>
                    <RecordRow
                      record={record}
                      highlight={record.id === sheet.lastSavedId}
                      onOpen={() => setOpenId(record.id)}
                      onEdit={() => edit(record)}
                      onDelete={() => remove([record])}
                    />
                  </li>
                ))}
              </ListCard>
            </div>
          ))}
        </div>
      ) : null}

      <RecordDetail
        record={open}
        timeZone={timeZone}
        onOpenChange={(next) => {
          if (!next) setOpenId(null);
        }}
        onEdit={() => open && edit(open)}
        onDelete={() => {
          if (!open) return;
          setOpenId(null);
          remove([open]);
        }}
        onAll={(name) =>
          router.push(`/records?search=1&term=${encodeURIComponent(name)}`)
        }
      />
    </BackLayers.Provider>
  );
}
