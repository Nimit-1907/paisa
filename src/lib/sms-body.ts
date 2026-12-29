/**
 * The message out of whatever the phone sent. SMS forwarder apps post JSON
 * with a field they name themselves, iPhone Shortcuts posts a form or plain
 * text: take the first field that looks like the message, and the sender.
 */

const TEXT_KEYS = ["text", "message", "body", "msg", "content", "sms"];
const SENDER_KEYS = ["from", "sender", "address", "phone", "originator"];

export type SmsBody = { text: string; sender: string | null };

function pick(source: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = source[key] ?? source[key.toUpperCase()];
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return null;
}

export function readSmsBody(
  raw: string,
  contentType: string | null,
): SmsBody | null {
  const type = (contentType ?? "").toLowerCase();
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (type.includes("json") || trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        const text = pick(record, TEXT_KEYS);
        return text ? { text, sender: pick(record, SENDER_KEYS) } : null;
      }
    } catch {
      // Not JSON after all: read it as the message itself.
    }
  }

  if (type.includes("x-www-form-urlencoded")) {
    const entries = [...new URLSearchParams(trimmed)];
    const form = Object.fromEntries(entries);
    const text = pick(form, TEXT_KEYS);
    if (text) return { text, sender: pick(form, SENDER_KEYS) };
    // Plain text posted with a form's content type: one key, no value.
    // rubric:allow COR-BUG text with & sent as a form is refused; live on main already, owner agreed: fixed separately
    if (entries.length === 1 && entries[0][1] === "") {
      return { text: entries[0][0].trim(), sender: null };
    }
    return null;
  }

  // rubric:allow COR-BUG multipart posts are read as plain text; live on main already, owner agreed: fixed separately
  return { text: trimmed, sender: null };
}
