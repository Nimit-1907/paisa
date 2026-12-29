import type { RecordDraft } from "@/components/records/record-sheet";
import { parseAmount } from "@/lib/amount";
import { instantToLocal, localToInstant } from "@/lib/dates";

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

export type Receipt = {
  status: "paid" | "failed" | "pending";
  type: "expense" | "income";
  /** Amount-field text ("1200.50"), or null when it is not certain. */
  amount: string | null;
  name: string | null;
  /** Local `yyyy-mm-ddThh:mm`, as printed. */
  at: string | null;
};

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const DAY = /\b(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})\b/i;
// "pmon": the reader often closes the gap in "pm on".
const TIME = /\b(\d{1,2}):(\d{2})\s*([ap])\.?m(?:on)?\b/i;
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

/** "09:18 pm on 28 Dec 2026", either way round, as a local date and time. */
export function readWhen(text: string): string | null {
  const day = DAY.exec(text);
  const time = TIME.exec(text);
  if (!day || !time) return null;

  const month = MONTHS.indexOf((day[2] ?? "").toLowerCase()) + 1;
  const hour = Number(time[1]);
  if (month === 0 || hour < 1 || hour > 12) return null;

  const hour24 = (hour % 12) + (time[3]?.toLowerCase() === "p" ? 12 : 0);
  const two = (value: number | string | undefined) =>
    String(value).padStart(2, "0");
  const local = `${day[3]}-${two(month)}-${two(day[1])}T${two(hour24)}:${time[2]}`;

  // Any zone will do: this only asks whether the day and time exist.
  return localToInstant(local, "UTC") ? local : null;
}

export function parseReceipt(reading: ReceiptReading): Receipt {
  const { header, body } = reading;
  return {
    status: readStatus(reading),
    type: cameIn(reading) ? "income" : "expense",
    amount: agreedAmount(reading.amounts),
    name: readName(reading.name),
    at: readWhen(header) ?? readWhen(body),
  };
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

function readName(text: string): string | null {
  const lines: string[] = [];
  for (const line of text.split("\n")) {
    // The name ends where the UPI ID or the account number starts.
    if (/@|x{4,}|\d{6,}|^\W*banking name/i.test(line)) break;
    // What the reader made of the picture beside the name: "(5) ", "+. ".
    const clean = line
      .replace(/^(?:\([^)]{0,2}\)|[^\p{L}\p{N}]+|\s)+/u, "")
      .trim();
    if (clean) lines.push(clean);
  }
  const name = lines
    .join(" ")
    .replace(/^(?:to|from)(?::\s*|\s+)/i, "")
    .slice(0, MAX_NAME)
    .trim();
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
  };
}

/** The time a payment gives for itself, unless it has not happened yet. */
export function notAfter(at: string | null, nowLocal: string): string {
  // Both are yyyy-mm-ddThh:mm, which sorts as text.
  return at && at <= nowLocal ? at : nowLocal;
}
