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

/** A message a form encoded ("Rs.5%20debited+at+A%26B"), or as it came. */
function plainText(raw: string): string {
  if (/\s/.test(raw)) return raw;
  try {
    return decodeURIComponent(raw.replace(/\+/g, " ")).trim();
  } catch {
    return raw;
  }
}

/**
 * A posted body as text, or null once it passes `max` bytes. The length a
 * sender declares can be missing or wrong, so the bytes are counted.
 */
export async function readCapped(
  body: ReadableStream<Uint8Array> | null,
  max: number,
): Promise<string | null> {
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

function fromFields(fields: Record<string, unknown>): SmsBody | null {
  const text = pick(fields, TEXT_KEYS);
  return text ? { text, sender: pick(fields, SENDER_KEYS) } : null;
}

export async function readSmsBody(
  raw: string,
  contentType: string | null,
): Promise<SmsBody | null> {
  const type = (contentType ?? "").toLowerCase();
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (type.includes("json") || trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return fromFields(parsed as Record<string, unknown>);
      }
    } catch {
      // Not JSON after all: read it as the message itself.
    }
  }

  if (type.includes("x-www-form-urlencoded")) {
    const entries = [...new URLSearchParams(trimmed)];
    const found = fromFields(Object.fromEntries(entries));
    if (found) return found;
    // Plain text posted with a form's content type. A field's name has no
    // spaces and a message does, so this one is all message, & and = too.
    if (/\s/.test(entries[0]?.[0] ?? "")) {
      return { text: plainText(trimmed), sender: null };
    }
    return null;
  }

  // What an iPhone Shortcut sends when its request body is a Form.
  if (type.includes("multipart/form-data")) {
    try {
      const form = await new Response(raw, {
        headers: { "content-type": contentType ?? "" },
      }).formData();
      return fromFields(Object.fromEntries(form));
    } catch {
      return null;
    }
  }

  return { text: trimmed, sender: null };
}
