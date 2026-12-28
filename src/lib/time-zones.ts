/**
 * Time zones: which ones exist, how to name them, and how to find one.
 *
 * The user's zone decides which day, and so which month, every record falls
 * in. The database reads it from profiles.timezone (user_timezone()); this
 * module is what the screens use to pick and describe it.
 */

export type TimeZoneInfo = {
  /** The IANA name, as stored: "Asia/Kolkata". */
  id: string;
  /** "Kolkata", "Buenos Aires". */
  city: string;
  /** "Asia", "America". Empty for "UTC". */
  region: string;
  /** "GMT+5:30", "GMT-5", "GMT". */
  offset: string;
};

/**
 * Zones renamed since the ICU data many runtimes ship. Chrome and Node still
 * list "Asia/Calcutta"; the profile stores "Asia/Kolkata". Both are the same
 * clock and Postgres knows both, so the current name is the one shown and
 * saved.
 */
const RENAMED: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Godthab": "America/Nuuk",
  "Pacific/Enderbury": "Pacific/Kanton",
};

/** The current name for a zone: "Asia/Calcutta" is "Asia/Kolkata". */
export function currentName(zone: string): string {
  return RENAMED[zone] ?? zone;
}

/** True when the runtime knows this IANA name. */
export function isTimeZone(value: string): boolean {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The zone this device is set to, or null when the runtime will not say. */
export function deviceTimeZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone && isTimeZone(zone) ? currentName(zone) : null;
  } catch {
    return null;
  }
}

const offsetFormats = new Map<string, Intl.DateTimeFormat>();

/** "GMT+5:30" for a zone at a given instant. */
function offsetOf(zone: string, at: Date): string {
  let format = offsetFormats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      timeZoneName: "shortOffset",
    });
    offsetFormats.set(zone, format);
  }
  const part = format
    .formatToParts(at)
    .find((piece) => piece.type === "timeZoneName");
  // UTC itself comes back as "GMT+0" from some runtimes.
  const value = part?.value ?? "GMT";
  return value === "GMT+0" ? "GMT" : value;
}

/** A zone's city, region and current offset. */
export function describeTimeZone(id: string, at = new Date()): TimeZoneInfo {
  const pieces = id.split("/");
  const city = (pieces[pieces.length - 1] ?? id).replaceAll("_", " ");
  return {
    id,
    city,
    region: pieces.length > 1 ? (pieces[0] ?? "") : "",
    offset: offsetOf(id, at),
  };
}

/**
 * Every zone the runtime lists, plus `include` if it is not among them.
 *
 * Renamed zones are listed by their current name. `include` is the saved
 * zone, added when the runtime does not list it (an alias Postgres accepts),
 * so the saved zone can always be seen selected.
 */
export function listTimeZones(include?: string | null): string[] {
  let zones: string[];
  try {
    zones = Intl.supportedValuesOf("timeZone");
  } catch {
    zones = ["UTC"];
  }
  const all = new Set(zones.map(currentName));
  all.add("UTC");
  if (include && isTimeZone(include)) all.add(currentName(include));
  return [...all];
}

/**
 * Zones matching a query on city, region, name or offset; best first.
 *
 * A city that starts with the query beats one that merely contains it, so
 * "lon" is London before Barcelona.
 */
export function searchTimeZones(
  query: string,
  at = new Date(),
  include?: string | null,
): TimeZoneInfo[] {
  const needle = query.trim().toLowerCase().replaceAll("_", " ");
  const zones = listTimeZones(include).map((id) => describeTimeZone(id, at));
  if (!needle) return zones.sort(byCity);

  const scored: { zone: TimeZoneInfo; score: number }[] = [];
  for (const zone of zones) {
    const city = zone.city.toLowerCase();
    const name = zone.id.toLowerCase().replaceAll("_", " ");
    const offset = zone.offset.toLowerCase();

    let score = -1;
    if (city.startsWith(needle)) score = 0;
    else if (city.includes(needle)) score = 1;
    else if (name.includes(needle)) score = 2;
    else if (offset.includes(needle)) score = 3;

    if (score >= 0) scored.push({ zone, score });
  }

  return scored
    .sort((a, b) => a.score - b.score || byCity(a.zone, b.zone))
    .map((entry) => entry.zone);
}

function byCity(a: TimeZoneInfo, b: TimeZoneInfo): number {
  return a.city.localeCompare(b.city);
}

/**
 * True when two zones show the same clock right now.
 *
 * Used to decide whether the device and the saved zone disagree: two names
 * for one clock ("Asia/Calcutta", "Asia/Kolkata") are not worth a question.
 */
export function sameClockNow(a: string, b: string, at = new Date()): boolean {
  if (a === b) return true;
  return offsetOf(a, at) === offsetOf(b, at);
}
