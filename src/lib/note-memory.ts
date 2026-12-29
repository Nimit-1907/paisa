import type { TransactionType } from "@/lib/schemas/transactions";

/** A note written before, and the category it had last. */
export type NoteMemory = {
  note: string;
  type: TransactionType;
  /** Null for a transfer, or when the category has since been deleted. */
  categoryId: string | null;
};

/** Fewer letters than this could be the start of anything. */
const ENOUGH = 3;

/**
 * The category a note usually has: "petrol" is Travel without saying so.
 *
 * The same words win over a longer note that starts with them. The list
 * arrives most used first, so of several that start the same way the one
 * written most is taken. Only categories still open are offered.
 */
export function rememberedCategory(
  typed: string,
  type: TransactionType,
  memory: NoteMemory[],
  openCategoryIds: string[],
): string | null {
  const wanted = typed.trim().toLowerCase();
  if (wanted.length < ENOUGH) return null;

  const usable = memory.filter(
    (entry) =>
      entry.type === type &&
      entry.categoryId !== null &&
      openCategoryIds.includes(entry.categoryId),
  );
  const match =
    usable.find((entry) => entry.note.toLowerCase() === wanted) ??
    usable.find((entry) => entry.note.toLowerCase().startsWith(wanted));
  return match?.categoryId ?? null;
}

/** Earlier notes that contain what is typed, but not the note itself. */
export function matchingNotes(
  typed: string,
  type: TransactionType,
  memory: NoteMemory[],
  limit = 6,
): NoteMemory[] {
  const wanted = typed.trim().toLowerCase();
  if (!wanted) return [];
  return memory
    .filter((entry) => {
      const note = entry.note.toLowerCase();
      return entry.type === type && note !== wanted && note.includes(wanted);
    })
    .slice(0, limit);
}
