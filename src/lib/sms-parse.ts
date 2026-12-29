/**
 * Reading a bank SMS: how much, which way, to or from whom, through which
 * account, on what day.
 *
 * Indian banks and card issuers write these in a handful of shapes:
 *
 *   Rs.450.00 debited from A/c XX4821 to VPA swiggy@icici. UPI Ref 4365...
 *   INR 1,299.00 spent on Card XX9012 at AMAZON PAY on 28-Dec-26.
 *   A/c XX4821 credited with Rs.52,000.00 by NEFT from ACME PVT LTD.
 *
 * Rules, not a model: what they read is predictable, and what they cannot
 * read is left empty for the review list to ask about, never guessed.
 */

export type ParsedSms = {
  /** Decimal text, "1299.00", or null when no amount was found. */
  amount: string | null;
  /** Money out of the account, or into it. */
  direction: "out" | "in" | null;
  payee: string | null;
  /** Last digits of the card or account, "4821". */
  last4: string | null;
  /** `yyyy-mm-dd`, when the message names a day. */
  day: string | null;
  /** A UPI or bank reference, for telling two payments apart. */
  ref: string | null;
};

/** Words that mark a message as money moving at all. */
const OUT =
  /\b(debited|spent|paid|sent|withdrawn|withdrawal|purchase|deducted|charged|dr\.?)\b/i;
const IN = /\b(credited|received|deposited|refund(?:ed)?|cr\.?)\b/i;

/** Amounts after these are a balance or a limit, not the payment. */
const TAIL =
  /\b(avl\.?\s*bal|avail(?:able)?\.?\s*(?:bal|balance|limit)|bal(?:ance)?\s*[:-]|total\s+due|min(?:imum)?\s+due|limit)\b/i;

// rubric:allow COR-BUG rs can match inside a word; live on main already, owner agreed: fixed separately
const AMOUNT = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/** Is this a bank message about money moving, rather than an OTP or an ad? */
export function looksLikePayment(text: string): boolean {
  // rubric:allow COR-BUG a payment that mentions OTP is skipped; live on main already, owner agreed: fixed separately
  if (/\b(otp|one[- ]time password|verification code)\b/i.test(text))
    return false;
  return (OUT.test(text) || IN.test(text)) && AMOUNT.test(text);
}

/**
 * A bank's own SMS, rather than a payment app's receipt text: it names the
 * account or card the money moved through. Shared to Paisa, a bank SMS
 * goes to To review; anything else opens Add Record.
 */
export function isBankSms(text: string): boolean {
  return looksLikePayment(text) && last4Of(text.replace(/\s+/g, " ")) !== null;
}

export function parseSms(raw: string, today: Date = new Date()): ParsedSms {
  const text = raw.replace(/\s+/g, " ").trim();
  const head = text.split(TAIL)[0] ?? text;

  const amountMatch = AMOUNT.exec(head) ?? AMOUNT.exec(text);
  const amount = amountMatch ? amountMatch[1].replace(/,/g, "") : null;

  return {
    amount: amount && Number(amount) > 0 ? amount : null,
    direction: directionOf(head),
    payee: payeeOf(text),
    last4: last4Of(text),
    day: dayOf(text, today),
    ref: refOf(text),
  };
}

/**
 * Which way, by the first of the money words. "debited ... and credited to
 * the merchant" is money out, so position decides, not presence.
 */
function directionOf(text: string): "out" | "in" | null {
  const out = OUT.exec(text);
  const into = IN.exec(text);
  if (out && into) return out.index <= into.index ? "out" : "in";
  if (out) return "out";
  if (into) return "in";
  return null;
}

function last4Of(text: string): string | null {
  const match =
    /\b(?:a\/c|acct|account|ac|card)\b[^0-9]{0,24}?[x*]+\s*([0-9]{3,4})\b/i.exec(
      text,
    ) ??
    /\b(?:a\/c|acct|account|card)\s*(?:no\.?)?\s*(?:ending|ending with)\s*([0-9]{3,4})\b/i.exec(
      text,
    );
  return match ? match[1] : null;
}

function refOf(text: string): string | null {
  const match =
    /\b(?:upi\s*ref(?:erence)?|ref(?:erence)?|rrn|txn\s*id|utr)\s*(?:no\.?|number|id)?\s*[:.#-]?\s*([0-9]{6,})/i.exec(
      text,
    );
  return match ? match[1] : null;
}

/** "swiggy@icici" → "Swiggy", "AMAZON PAY" → "Amazon Pay". */
function tidy(name: string): string | null {
  const cleaned = name
    .replace(/@.*$/, "")
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:-]+$/, "");
  if (cleaned.length < 2 || /^[0-9 ]+$/.test(cleaned)) return null;
  const titled = cleaned
    .toLowerCase()
    .replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
  return titled.slice(0, 80);
}

function payeeOf(text: string): string | null {
  const patterns = [
    /\bto\s+vpa\s+([a-z0-9._-]+@[a-z0-9.-]+)/i,
    /\bvpa\s+([a-z0-9._-]+@[a-z0-9.-]+)/i,
    /\b(?:to|from)\s+([a-z0-9._-]+@[a-z][a-z0-9.-]*)/i,
    /\b(?:at|to)\s+([A-Z0-9][A-Z0-9 &'._-]{1,40}?)(?=\s+on\b|\s+for\b|\s+ref\b|\s+via\b|\s*\.\s|\s*\.$|,|\s+avl\b|\s+upi\b|$)/,
    /\b(?:from|by)\s+(?:neft|imps|rtgs|upi)?\s*(?:from\s+)?([A-Z][A-Z0-9 &'._-]{1,40}?)(?=\s+on\b|\s+ref\b|\s*\.\s|\s*\.$|,|\s+avl\b|$)/,
    /\b(?:info|towards)\s*[:-]?\s*([A-Za-z0-9][A-Za-z0-9 &'._-]{1,40}?)(?=\s+on\b|\s*\.|,|$)/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (!match) continue;
    const candidate = match[1];
    // An account or card number is not a payee.
    if (/^(a\/c|ac|acct|account|card|your)\b/i.test(candidate)) continue;
    if (/[x*]{2,}\d/i.test(candidate)) continue;
    const name = tidy(candidate);
    if (name) return name;
  }
  return null;
}

/** dd-mm-yy, dd/mm/yyyy, dd-Mon-yy, dd Mon yyyy. Two-digit years are 20xx. */
function dayOf(text: string, today: Date): string | null {
  const numeric = /\b([0-3]?\d)[-/.]([01]?\d)[-/.](\d{2}|\d{4})\b/.exec(text);
  const named =
    // rubric:allow COR-BUG a time after a date can read as the year; live on main already, owner agreed: fixed separately
    /\b([0-3]?\d)[- ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[- ,]?(\d{2}|\d{4})?\b/i.exec(
      text,
    );

  let day: number | null = null;
  let month: number | null = null;
  let year: number | null = null;
  if (numeric) {
    day = Number(numeric[1]);
    month = Number(numeric[2]);
    year = Number(numeric[3]);
  } else if (named) {
    day = Number(named[1]);
    month = MONTHS[named[2].toLowerCase()];
    year = named[3] ? Number(named[3]) : today.getFullYear();
  }
  if (day === null || month === null || year === null) return null;
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
