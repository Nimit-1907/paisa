import { distinctTints, type TintKey } from "@/lib/tokens";

/** Two rows of four on Add Record, the last one All. */
const SHOWN = 7;

type Tinted = { id: string; tint?: string | null };

/** The categories Add Record offers without opening All. */
export const shownCategories = <T extends Tinted>(categories: T[]): T[] =>
  categories.length > SHOWN + 1 ? categories.slice(0, SHOWN) : categories;

/**
 * The colour each of those has, by id.
 *
 * Shared so Food is the same colour on Home as on Add Record: the colour is
 * what somebody learns, and two answers would teach nothing.
 */
export function shownTints(categories: Tinted[]): Map<string, TintKey> {
  const shown = shownCategories(categories);
  const tints = distinctTints(shown.map((category) => category.tint));
  return new Map(shown.map((category, index) => [category.id, tints[index]!]));
}
