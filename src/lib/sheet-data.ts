/**
 * The Add Record sheet's pickers, as the (app) layout streams them.
 *
 * Its own module rather than record-sheet-provider.tsx: that one is a
 * client module, and a plain value imported from one into a Server
 * Component arrives as a client reference, not the object.
 */
import type {
  AccountOption,
  CategoryOption,
} from "@/components/shared/entry-pickers";
import type { NoteMemory } from "@/lib/note-memory";
import { NO_LAST_ACCOUNTS } from "@/lib/entry-account";
import type { EntryDefaults, QuickAdd } from "@/lib/queries/accounts";

/** The running month's limit, less everything spent in it. */
export type MonthLeft = {
  /** Minor units as text; below zero when the month is over its limit. */
  left: string;
  /** First and last day of the month, `yyyy-mm-dd`. */
  startsOn: string;
  endsOn: string;
};

/** What the sheet's pickers need, loaded once by the (app) layout. */
export type SheetData = {
  accounts: AccountOption[];
  categories: CategoryOption[];
  entryDefaults: EntryDefaults;
  /** The things this person buys over and over, as one-tap chips. */
  quickAdds: QuickAdd[];
  /** Notes written before and where each went, offered as you type. */
  noteHints: NoteMemory[];
  /** Payees used before, most used first. */
  payeeHints: string[];
  /** Every tag used before. */
  tagNames: string[];
  /** What the month's limit has left, or null when no limit is set. */
  monthLeft: MonthLeft | null;
  /** False when the balance lookup failed, so the sheet can say so. */
  balancesKnown: boolean;
  /** True when none of it could be loaded: Add says so and offers a retry. */
  failed?: boolean;
};

/** What the sheet has when its data could not be loaded: nothing to pick. */
export const EMPTY_SHEET_DATA: SheetData = {
  accounts: [],
  categories: [],
  entryDefaults: {
    lastAccounts: NO_LAST_ACCOUNTS,
    suggestedCategoryIds: [],
    partOfDay: "night",
  },
  quickAdds: [],
  noteHints: [],
  payeeHints: [],
  tagNames: [],
  monthLeft: null,
  balancesKnown: false,
};
