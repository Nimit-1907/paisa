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

/**
 * What a repeated spend is called: the note more than half of them have,
 * as it was last written. The records come newest first. No clear name is
 * null, not a guess.
 */
export function usualNote(notes: (string | null)[]): string | null {
  const said = new Map<string, { text: string; times: number }>();
  for (const note of notes) {
    const text = note?.trim();
    if (!text) continue;
    const entry = said.get(text.toLowerCase()) ?? { text, times: 0 };
    entry.times += 1;
    said.set(text.toLowerCase(), entry);
  }
  for (const { text, times } of said.values()) {
    if (times * 2 > notes.length) return text;
  }
  return null;
}

/**
 * One shortcut per thing. Chai at ₹15, ₹20 and ₹30 is three habits to the
 * database and one to the person, and it would push out everything else, so
 * only the price paid most often stays. The list arrives most used first.
 */
export function onePerNote<
  T extends { note: string | null; categoryId: string },
>(quickAdds: T[]): T[] {
  const seen = new Set<string>();
  return quickAdds.filter((quick) => {
    if (!quick.note) return true;
    const key = `${quick.categoryId} ${quick.note.trim().toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
