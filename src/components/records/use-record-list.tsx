"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { useTimeZone } from "@/components/profile-provider";
import { RecordDetail } from "@/components/records/record-detail";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { BackLayers } from "@/hooks/use-back-layer";
import { useRemoveRecords } from "@/hooks/use-remove-records";
import type { TransactionRow } from "@/lib/queries/transactions";
import { draftOf } from "@/lib/record-draft";

/**
 * A short list of records on a screen that is not Activity: Home, an
 * account. What each row does, and the sheet a tap opens, are Activity's own.
 */
export function useRecordList(rows: TransactionRow[]) {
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

  return {
    shown,
    timeZone,
    /** Spread onto its `RecordRow`. */
    rowProps: (record: TransactionRow) => ({
      record,
      highlight: record.id === sheet.lastSavedId,
      onOpen: () => setOpenId(record.id),
      onEdit: () => edit(record),
      onDelete: () => remove([record]),
    }),
    detail: (
      <BackLayers.Provider value={true}>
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
    ),
  };
}
