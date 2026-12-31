import type { RecordDraft } from "@/components/records/record-sheet";
import { parseAmount } from "@/lib/amount";
import { instantToLocal, localToInstant } from "@/lib/dates";
import { bankIn } from "./banks";

/** What the reader saw on a receipt, by the part of the picture it was in. */
export type ReceiptReading = {
  /** The coloured band across the top, or "" when there is none. */
  header: string;
  body: string;
  /** The lines beside the amount: a name, then often a UPI ID. */
  name: string;
  /** One per place the amount is printed; null where the checks failed. */
  amounts: (string | null)[];
  /** A red band across the top, which only a failed payment has. */
  redHeader: boolean;
};

/** The person's own bank account or card, as a receipt prints it. */
export type ReceiptCard = { last4: string | null; bank: string | null };

export type Receipt = {
  status: "paid" | "failed" | "pending";
  type: "expense" | "income";
  /** Amount-field text ("1200.50"), or null when it is not certain. */
  amount: string | null;
  name: string | null;
  /** Local `yyyy-mm-ddThh:mm`, as printed. */
  at: string | null;
  /** What it was paid from, or came into. Null when it does not say. */
  card: ReceiptCard | null;
};

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
// Two digits are a year only from 20 on, and never when they start a time:
// "28 Dec 12:30" has no year in it.
const YEAR = String.raw`(\d{4}|'?[2-9]\d)(?![:.]?\d)`;
const DAY = new RegExp(
  String.raw`\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+(${MONTHS.join("|")})[a-z]*\.?,?[\s-]+${YEAR}`,
  "i",
);
const MONTH_FIRST = /\b([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/i;
const NUMBERS = new RegExp(String.raw`\b(\d{1,2})([/.-])(\d{1,2})\2${YEAR}`);
const YEAR_FIRST = /\b(\d{4})-(\d{2})-(\d{2})(?!\d)/;
// "pmon": the reader often closes the gap in "pm on".
const TIME = /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])\.?m(?:on)?\b/i;
const TIME_24 = /\b([01]?\d|2[0-3]):([0-5]\d)(?![\d:]*\s*[ap]\.?m)/i;
/** Plain digits, or grouped the Indian or the Western way. */
const WELL_FORMED =
  /^(?:[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d?(?:,\d{2})*,\d{3}|0(?=\.))(?:\.\d{1,2})?$/;
const MAX_NAME = 60;

export function isAmountText(text: string): boolean {
  return WELL_FORMED.test(text) && Number(text.replace(/,/g, "")) > 0;
}

/**
 * The amount, only when every place it is printed was read, and agrees. A blank costs a few
 * taps; a believable wrong figure costs a wrong record.
 */
export function agreedAmount(amounts: (string | null)[]): string | null {
  const read = new Set(amounts);
  const [only] = read;
  if (read.size !== 1 || !only || !isAmountText(only)) return null;
  return only.replace(/,/g, "");
}

const two = (value: number | string | undefined) =>
  String(value).padStart(2, "0");

const fullYear = (year = "") =>
  year.length < 4 ? `20${year.replace("'", "")}` : year;

/** The first day printed, `yyyy-mm-dd`, and the line it is on. */
function readDay(text: string): { day: string; line: string } | null {
  for (const line of text.split("\n")) {
    const iso = YEAR_FIRST.exec(line);
    if (iso) return { day: iso[0], line };
    const named = DAY.exec(line);
    const first = MONTH_FIRST.exec(line);
    const numbers = NUMBERS.exec(line);
    const [date, name, year] = named
      ? [named[1], named[2], named[3]]
      : [first?.[2], first?.[1], first?.[3]];
    const month = MONTHS.indexOf((name ?? "").toLowerCase()) + 1;
    if (month > 0) {
      return { day: `${fullYear(year)}-${two(month)}-${two(date)}`, line };
    }
    if (numbers) {
      const [, d, , m, y] = numbers;
      return { day: `${fullYear(y)}-${two(m)}-${two(d)}`, line };
    }
  }
  return null;
}

/**
 * "09:18 pm on 28 Dec 2026", either way round, as a local date and time.
 *
 * The time beside the day comes first: the phone's own clock is on a
 * screenshot too, and without am or pm no other time counts. A day alone is taken at midday, or at nothing when
 * a time is `required`.
 */
export function readWhen(text: string, required = false): string | null {
  const found = readDay(text);
  if (!found) return null;

  let clock = "12:00";
  const time24 = TIME_24.exec(found.line);
  const time = TIME.exec(found.line) ?? (time24 ? null : TIME.exec(text));
  if (time) {
    const hour = Number(time[1]);
    if (hour < 1 || hour > 12) return null;
    const hour24 = (hour % 12) + (time[3]?.toLowerCase() === "p" ? 12 : 0);
    clock = `${two(hour24)}:${time[2]}`;
  } else if (time24) {
    clock = `${two(time24[1])}:${time24[2]}`;
  } else if (required) {
    return null;
  }

  const local = `${found.day}T${clock}`;
  // Any zone will do: this only asks whether the day and time exist.
  return localToInstant(local, "UTC") ? local : null;
}

export function parseReceipt(reading: ReceiptReading): Receipt {
  const { header, body } = reading;
  const type = cameIn(reading) ? "income" : "expense";
  const amount = agreedAmount(reading.amounts);
  return {
    status: readStatus(reading),
    type,
    amount,
    name: readName(reading.name),
    at:
      readWhen(header, true) ??
      readWhen(body, true) ??
      readWhen(header) ??
      readWhen(body),
    card: readCard(body, type, amount),
  };
}

const PAID_FROM =
  /^\W*(?:debited from|paid (?:from|using|via)|from account|payment method)\b/i;
const CAME_INTO = /^\W*(?:credited to|deposited (?:to|in|into))\b/i;
/** Where the lines about that account end: the next thing on the receipt. */
const NEXT_PART =
  /^\W*(?:debited|credited|paid|received|sent|to|from|utr|upi|transaction|banking name)\b/i;
/** "XXXXXX1234", "•••• 1234". */
const MASKED = /[x*•·×.]{2,}[\s-]*(\d{4})(?!\d)/i;
/** "State Bank of India 1234", and not "HDFC Bank ₹1500" or "1500.00". */
const BANK_DIGITS =
  /\bbank\b(?!.{0,12}\b(?:rs|inr)\b)[a-z\s().•·*-]{0,12}(\d{4})(?!\d|[.,]\d)/i;

/**
 * The digits after a bank's name, unless they could be the amount with its
 * sign unread: that takes an amount which is certain, and different.
 */
function bankDigits(text: string, amount: string | null): string | null {
  const digits = BANK_DIGITS.exec(text)?.[1] ?? null;
  return amount && digits !== amount.split(".")[0] ? digits : null;
}

const TO = /^\W*(?:paid to|payment to|sent to|to)\b/i;
const FROM = /^\W*(?:received from|from)\b/i;
/** The outcome or the amount, which come after a person and not in between. */
const PERSON_ENDS =
  /\b(?:completed|success(?:ful)?)\b|^\W*(?:rs\.?\s*)?[\d,]+(?:\.\d{1,2})?\W*$/i;

/** Whether the line after these is still about who was paid, or who paid. */
function isTheirs(before: string[], type: Receipt["type"]): boolean {
  const [them, me] = type === "income" ? [FROM, TO] : [TO, FROM];
  for (const line of before.toReversed()) {
    if (them.test(line)) return true;
    if (me.test(line) || PERSON_ENDS.test(line) || readDay(line)) return false;
  }
  return false;
}

/**
 * The person's own account on the receipt, never the other side's.
 *
 * By its label where there is one. Without, only a bank with its digits
 * after it, and only when there is a single one of those.
 */
function readCard(
  body: string,
  type: Receipt["type"],
  amount: string | null,
): ReceiptCard | null {
  const lines = body.split("\n");
  const label = type === "income" ? CAME_INTO : PAID_FROM;
  const at = lines.findIndex((line) => label.test(line));

  if (at >= 0) {
    const after = lines.slice(at + 1, at + 4);
    const end = after.findIndex((line) => NEXT_PART.test(line));
    const about = [lines[at], ...(end < 0 ? after : after.slice(0, end))].join(
      "\n",
    );
    const last4 = MASKED.exec(about)?.[1] ?? bankDigits(about, amount);
    const bank = bankIn(about);
    return last4 || bank ? { last4, bank } : null;
  }

  const banks = lines.filter(
    (line, index) =>
      bankDigits(line, amount) !== null &&
      !NEXT_PART.test(line) &&
      !isTheirs(lines.slice(0, index), type),
  );
  const [only] = banks;
  if (banks.length !== 1 || !only) return null;
  return { last4: bankDigits(only, amount), bank: bankIn(only) };
}

// "Falled" and "Faiied" are how the reader sometimes sees Failed.
const FAILED =
  "fa[il1]{1,2}ed|declined|cancell?ed|unsuccessful|rejected|could not be (?:completed|processed)";
const WAITING = "pending|processing|in progress|being processed";
// "Payment", "Payment to Asha", "Payment of ₹450 has been". Not "for": what
// follows that is a note, and "Payment for pending dues" was paid.
const PAYMENT =
  "\\b(?:payment|transaction|transfer)(?:\\s+(?:to|of|from)\\s.{1,40}?)?(?:\\s+(?:is|was|has|has been))?\\s+";
/** A line about the payment that says so, or a line that says only that. */
function says(words: string): RegExp {
  // Alone but for an icon read as a letter, or the amount: "₹450 Failed".
  return new RegExp(
    `${PAYMENT}(?:${words})\\b(?!\\s+(?:fee|charge))|^(?:\\W*\\w?\\W+|\\W*[\\d,.]+\\s+)?(?:${words})\\W*$`,
    "im",
  );
}
const SAYS_FAILED = says(FAILED);
const SAYS_WAITING = says(WAITING);

function readStatus({
  header,
  body,
  redHeader,
}: ReceiptReading): Receipt["status"] {
  const text = `${header}\n${body}`;
  if (redHeader || SAYS_FAILED.test(text)) return "failed";
  if (SAYS_WAITING.test(text)) return "pending";
  return "paid";
}

function cameIn({ header, body, name }: ReceiptReading): boolean {
  const text = `${header}\n${body}`;
  // A transfer names both accounts; the one it was paid from decides.
  if (/^\W*(?:paid to|payment to|sent to|debited from)\b/im.test(text)) {
    return false;
  }
  return (
    /^\W*(?:received|credited to|(?:money|payment|you) received)\b/im.test(
      text,
    ) || /^\W*from\b/i.test(name)
  );
}

/** "Paid to" and the like, before the name or on a line above it. */
const WHOSE =
  /^(?:(?:paid|sent|payment) to|received from|to|from)(?:\s*:\s*|\s+|$)/i;
/** What a receipt prints under the name, which is no part of it. */
const NOT_A_NAME =
  /^\W*(?:banking name|upi\b|utr\b|(?:transaction|reference|ref|order) (?:id|no|number)\b|debited from|credited to|paid (?:from|using|via|on)|payment method)|^\W*(?:completed|success(?:ful)?|(?:payment|transaction) successful)\W*$/i;
/** A figure alone on its line, with or without its sign. */
const FIGURE = /^\W*(?:rs\.?\s*)?[\d,]+(?:\.\d{1,2})?\W*$/i;

function readName(text: string): string | null {
  const lines: string[] = [];
  for (const line of text.split("\n")) {
    // The name ends where the UPI ID, the account number or anything else
    // the receipt says begins.
    if (/@|x{4,}|\d{6,}/i.test(line) || NOT_A_NAME.test(line)) break;
    if (readDay(line) || TIME.test(line)) break;
    if (lines.length > 0 && FIGURE.test(line)) break;
    // What the reader made of the picture beside the name: "(5) ", "+. ".
    const clean = line
      .replace(/^(?:\([^)]{0,2}\)|[^\p{L}\p{N}]+|\s)+/u, "")
      .trim();
    const own = lines.length > 0 ? clean : clean.replace(WHOSE, "");
    if (own) lines.push(own);
  }
  const name = lines.join(" ").slice(0, MAX_NAME).trim();
  return name || null;
}

/** A receipt as the start of a new record: Add Record opens on it. */
export function receiptDraft(
  receipt: Receipt,
  {
    decimals,
    timeZone,
    now,
  }: { decimals: number; timeZone: string; now: Date },
): Omit<RecordDraft, "mode"> {
  const parsed = receipt.amount ? parseAmount(receipt.amount, decimals) : null;

  return {
    id: "shared",
    type: receipt.type,
    amount: parsed?.ok ? parsed.minor.toString() : "0",
    accountId: "",
    toAccountId: null,
    categoryId: null,
    note: receipt.name,
    occurredAtLocal: notAfter(receipt.at, instantToLocal(now, timeZone)),
    recurringRuleId: null,
    card: receipt.card ?? undefined,
  };
}

/** How far ahead a receipt's clock may be of the phone's. */
const CLOCKS_APART_MS = 5 * 60 * 1000;

/**
 * Whether the date is a guess: none was read, or one still to come, which
 * is a misreading. `receiptDraft` puts now in its place, and that is said.
 */
export function dateUnsure(
  at: string | null,
  { timeZone, now }: { timeZone: string; now: Date },
): boolean {
  const instant = at && localToInstant(at, timeZone);
  if (!instant) return true;
  // Midday is what a day with no time on it is given, so before noon today's
  // receipt looks late. The day was read, and the time becomes now.
  const today = instantToLocal(now, timeZone).slice(0, 10);
  if (at === `${today}T12:00`) return false;
  return instant.getTime() - now.getTime() > CLOCKS_APART_MS;
}

/** The time a payment gives for itself, unless it has not happened yet. */
export function notAfter(at: string | null, nowLocal: string): string {
  // Both are yyyy-mm-ddThh:mm, which sorts as text.
  return at && at <= nowLocal ? at : nowLocal;
}
