import type { ReceiptCard } from "./parse";
import { bankIn } from "./banks";

/**
 * The person's own account for the bank or card on a receipt.
 *
 * What they chose for these digits before comes first, then an account named
 * after the digits, then the only one at that bank. Two that could be it is
 * null: the wrong account is harder to notice than one still to pick.
 */
export function matchAccount(
  card: ReceiptCard,
  accounts: { id: string; name: string }[],
  remembered: string | null,
): string | null {
  if (accounts.some(({ id }) => id === remembered)) return remembered;
  if (accounts.length === 1) return accounts[0]!.id;

  const { last4, bank } = card;
  const digitsOf = (name: string) => /(?<!\d)\d{4}(?!\d)/.exec(name)?.[0];
  const named = accounts.filter(
    ({ name }) => last4 && digitsOf(name) === last4,
  );
  if (named.length === 1) return named[0]!.id;

  const atBank = accounts.filter(
    ({ name }) =>
      bank !== null &&
      bankIn(name) === bank &&
      // Named after other digits, it is another card.
      !(last4 && digitsOf(name)),
  );
  return atBank.length === 1 ? atBank[0]!.id : null;
}

/**
 * Shops nearly everybody files the same way, by the category's own name as
 * Paisa first made it. The first that fits wins, so Instamart is before
 * Swiggy.
 */
const SHOPS: [string, RegExp][] = [
  [
    "groceries",
    /\b(?:instamart|big ?basket|blinkit|zepto(?:now)?|d-?mart|jiomart|reliance (?:fresh|smart)|kirana|provision|supermarket|super market|dairy|vegetables?)\b/i,
  ],
  [
    "food",
    /\b(?:swiggy|zomato|domino'?s|mcdonald'?s|kfc|pizza|burger|starbucks|restaurants?|cafe|bakery|sweets|tea|chai|juice|dhaba|biryani|caterers?)\b/i,
  ],
  [
    "fuel",
    /\b(?:petrol(?:eum)?|petroleums|fuels?|filling station|hpcl|bpcl|iocl|indian ?oil)\b/i,
  ],
  ["travel", /\b(?:irctc|make ?my ?trip|goibibo|redbus|indigo|oyo|airbnb)\b/i],
  ["transport", /\b(?:uber|ola|rapido|metro|parking|fastag|auto ?rickshaw)\b/i],
  [
    "health",
    /\b(?:pharmacy|pharm ?easy|medicals?|medicos?|chemists?|hospital|clinic|apollo|1mg|netmeds)\b/i,
  ],
  [
    "entertainment",
    /\b(?:netflix|hotstar|spotify|book ?my ?show|pvr|inox|cinemas?)\b/i,
  ],
  [
    "bills",
    /\b(?:airtel|jio|vodafone|bsnl|electricity|broadband|recharge|power|torrent)\b/i,
  ],
  [
    "shopping",
    /\b(?:amazon|flipkart|myntra|meesho|ajio|nykaa|decathlon|ikea)\b/i,
  ],
  ["education", /\b(?:school|college|university|tuitions?)\b/i],
];

/** A category for a well-known shop, if this person still has one so named. */
export function shopCategory(
  name: string | null,
  categories: { id: string; name: string; kind: "income" | "expense" }[],
): string | null {
  const wanted = name && SHOPS.find(([, shop]) => shop.test(name))?.[0];
  if (!wanted) return null;
  return (
    categories.find(
      (category) =>
        category.kind === "expense" &&
        category.name.trim().toLowerCase() === wanted,
    )?.id ?? null
  );
}
