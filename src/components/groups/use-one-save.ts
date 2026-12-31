"use client";

import * as React from "react";

/**
 * One id for one thing being saved. Sent again unchanged, after an answer
 * that never came, it is the same id and the database saves it once.
 * Changed first it is a new one, or the change would be taken for the save
 * before it; and so is the next time the sheet opens.
 */
function useSaveId(open: boolean): (saved: unknown) => string {
  const last = React.useRef<{ text: string; id: string } | null>(null);
  React.useEffect(() => {
    if (open) last.current = null;
  }, [open]);
  return React.useCallback((saved: unknown) => {
    const text = JSON.stringify(saved);
    if (last.current?.text !== text) last.current = { text, id: uuid() };
    return last.current.id;
  }, []);
}

type SheetError = { message: string; field?: string } | null;

/**
 * Saving a bill or a payment once. The id that makes a repeat harmless, and
 * the question asked when it looks like one already there: it is answered
 * by the save button ("Add anyway"), and goes when `about` changes, since a
 * different bill is a different question. `question` marks where it is
 * written, at the foot of a sheet that may be scrolled out of sight.
 */
export function useOneSave({
  open,
  error,
  setError,
  about,
}: {
  open: boolean;
  error: SheetError;
  setError: React.Dispatch<React.SetStateAction<SheetError>>;
  about: string[];
}) {
  const saveId = useSaveId(open);
  const anyway = error?.field === "duplicate";
  const question = React.useRef<HTMLDivElement>(null);
  const key = JSON.stringify(about);

  React.useEffect(() => {
    setError((now) => (now?.field === "duplicate" ? null : now));
  }, [key, setError]);

  React.useEffect(() => {
    if (anyway) question.current?.scrollIntoView({ block: "nearest" });
  }, [anyway]);

  return {
    saveId,
    anyway,
    question,
    /** What the foot of the sheet says; a field's own error is beside it. */
    footError: error && (!error.field || anyway) ? error.message : null,
  };
}

/** crypto.randomUUID needs https, which a phone on the LAN does not have. */
function uuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4),
    hex.slice(4, 6),
    hex.slice(6, 8),
    hex.slice(8, 10),
    hex.slice(10),
  ]
    .map((part) => part.join(""))
    .join("-");
}
