/**
 * The picture between the share sheet and the page that reads it.
 *
 * public/sw.js puts it here, under the same names; a page navigation
 * cannot carry a file any other way.
 */
const CACHE = "paisa-share";
const HELD = "/share/held/";
const KEEP_MS = 10 * 60 * 1000;

/** How long it may still be kept; nothing, or less, when it is too old. */
function timeLeft(held: Response): number {
  const age = Date.now() - Number(held.headers.get("x-held-at"));
  return age >= 0 ? KEEP_MS - age : 0;
}

/**
 * The picture of one share, once: the held copy is gone as soon as it is
 * read. By its number, so one shared a moment later is left for its own page.
 */
export async function takeHeldReceipt(share: string): Promise<Blob | null> {
  if (!("caches" in window)) return null;
  const cache = await caches.open(CACHE);
  const key = HELD + encodeURIComponent(share);
  const held = await cache.match(key);
  if (!held) return null;
  const picture = await held.blob();
  await cache.delete(key);
  return timeLeft(held) > 0 ? picture : null;
}

/**
 * Deletes one nobody came back for, after signing in or unlocking was
 * abandoned. Gives how long until the next has to go, or null with none.
 */
export async function dropStaleReceipts(): Promise<number | null> {
  const cache = await caches.open(CACHE);
  let next: number | null = null;
  for (const key of await cache.keys()) {
    const held = await cache.match(key);
    if (!held) continue;
    const left = timeLeft(held);
    if (left <= 0) await cache.delete(key);
    else next = Math.min(next ?? left, left);
  }
  return next;
}
