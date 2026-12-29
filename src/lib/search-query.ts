import { tryToMinor } from "@/lib/money";

/** Why a record came back from a search: what it was found by. */
export type SearchReason = "amount" | "note" | "payee" | "category" | "account";

/** The words the search screen uses for each reason. */
export const REASON_LABEL: Record<SearchReason, string> = {
  amount: "Amount",
  note: "Note",
  payee: "Payee",
  category: "Category",
  account: "Account",
};

export function isSearchReason(value: unknown): value is SearchReason {
  return (
    value === "amount" ||
    value === "note" ||
    value === "payee" ||
    value === "category" ||
    value === "account"
  );
}

/**
 * The amount a search means, in minor units, or null when it is not one.
 *
 * Only a query that is nothing but a number counts: "649", "₹649",
 * "Rs 649", "1,200.50". "649 netflix" is words, and is searched as text. Zero is not
 * an amount any record can have.
 */
export function searchAmount(term: string, decimals: number): bigint | null {
  // "Rs 649" and "INR 649" are how amounts are written in India.
  const trimmed = term.trim().replace(/^(rs\.?|inr)\s*/i, "");
  // An optional symbol, then digits with grouping, or a bare ".50". The
  // symbol class leaves out "." and ",", or ".50" would lose its point and
  // be searched as 50.
  if (!/^[^\p{L}\d.,]{0,3}\s*(\d[\d,\s]*)?(\.\d+)?$/u.test(trimmed))
    return null;
  const digits = trimmed.replace(/^[^\d.]+/, "");
  if (!/\d/.test(digits)) return null;
  const minor = tryToMinor(digits, decimals);
  return minor !== null && minor > 0n ? minor : null;
}
