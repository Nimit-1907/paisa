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

/**
 * "Rs.450", "INR 450", "₹450". The currency starts a word, so "users 500"
 * is no amount; "byRs.450", a space the bank forgot, still is one.
 */
const AMOUNT =
  /(?:(?:^|[^A-Za-z])(?:[Rr][Ss]\.?|[Ii][Nn][Rr])|[a-z](?:Rs\.?|INR)|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/;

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

const OTP = /\b(?:otp|one[- ]time password|verification code)\b/i;

/** "Never share your OTP with anyone", at the end of many real debits. */
const OTP_WARNING =
  /\b(?:never|not|don['’]?t)\b[^.!]{0,30}\b(?:share|disclose|reveal|tell|give|ask)\b[^.!]*/gi;

/** Money that has moved, not money a code is asked for. */
const MOVED =
  /\b(?:debited|credited|spent|withdrawn|deducted|received|deposited)\b/i;

/**
 * A message that carries a one-time code. Only mentioning one is not
 * enough: banks end real debits with "never share your OTP". When it is
 * unclear it counts as a code, because a code must not be kept.
 */
function carriesCode(text: string): boolean {
  if (!OTP.test(text)) return false;
  // Amounts, card digits and dates aside, is there a bare 4 to 8 digit number?
  const bare = text
    .replace(new RegExp(AMOUNT.source, "g"), " ")
    .replace(/[x*]+\s*\d+/gi, " ")
    .replace(/\d+(?:[-/.:]\w+)+/g, " ");
  const hasNumber = /(?:^|[^\w-])\d{4,8}(?![\w-])/.test(bare);
  if (!hasNumber) return !MOVED.test(text);
  // A number is there: it is the code unless OTP is only in the warning.
  if (OTP.test(text.replace(OTP_WARNING, " "))) return true;
  return new RegExp(`${OTP.source}[^0-9.]{0,15}\\d{4,8}(?!\\d)`, "i").test(
    bare,
  );
}

/** Is this a bank message about money moving, rather than an OTP or an ad? */
export function looksLikePayment(text: string): boolean {
  if (carriesCode(text)) return false;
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

/** The year of a day given without one: "31 Dec" read on 1 January is last year's. */
function yearNear(day: number, month: number, today: Date): number {
  const year = today.getFullYear();
  const tomorrow = today.getTime() + 24 * 60 * 60 * 1000;
  return Date.UTC(year, month - 1, day) > tomorrow ? year - 1 : year;
}

/** dd-mm-yy, dd/mm/yyyy, dd-Mon-yy, dd Mon yyyy. Two-digit years are 20xx. */
function dayOf(text: string, today: Date): string | null {
  const numeric = /\b([0-3]?\d)[-/.]([01]?\d)[-/.](\d{2}|\d{4})\b/.exec(text);
  // A year, unless what follows says it is a time: "29 Dec 14:35".
  const named =
    /\b([0-3]?\d)[- ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b(?:[- ,]{1,2}(\d{4}|\d{2})\b(?!\s*(?:[:.]\d|[ap]\.?m\b|hrs?\b)))?/i.exec(
      text,
    ) ??
    /\b([0-3]?\d)(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(\d{4}|\d{2})\b/i.exec(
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
    year = named[3] ? Number(named[3]) : yearNear(day, month, today);
  }
  if (day === null || month === null || year === null) return null;
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * What receive_sms() takes for one message. The phone's link and a message
 * the user hands over themselves both go through here, so they read alike.
 */
export function receiveArgs(
  token: string,
  body: string,
  sender: string | null,
) {
  const parsed = parseSms(body);
  return {
    p_token: token,
    p_body: body.slice(0, 1000),
    ...(sender ? { p_sender: sender } : {}),
    ...(parsed.amount ? { p_amount: parsed.amount } : {}),
    ...(parsed.direction ? { p_direction: parsed.direction } : {}),
    ...(parsed.payee ? { p_payee: parsed.payee } : {}),
    ...(parsed.last4 ? { p_last4: parsed.last4 } : {}),
    ...(parsed.day ? { p_day: parsed.day } : {}),
    ...(parsed.ref ? { p_ref: parsed.ref } : {}),
  };
}
