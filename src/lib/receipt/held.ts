/**
 * The picture between the share sheet and the page that reads it.
 *
 * public/sw.js puts it here, under the same names; a page navigation
 * cannot carry a file any other way.
 */
const CACHE = "paisa-share";
const KEY = "/share/held";
const KEEP_MS = 10 * 60 * 1000;

function fresh(held: Response): boolean {
  const age = Date.now() - Number(held.headers.get("x-held-at"));
  return age >= 0 && age < KEEP_MS;
}

/** The shared picture, once: the held copy is gone as soon as it is read. */
export async function takeHeldReceipt(): Promise<Blob | null> {
  if (!("caches" in window)) return null;
  const cache = await caches.open(CACHE);
  const held = await cache.match(KEY);
  if (!held) return null;
  const picture = await held.blob();
  await cache.delete(KEY);
  return fresh(held) ? picture : null;
}

/** One nobody came back for, after signing in or unlocking was abandoned. */
export async function dropStaleReceipt(): Promise<void> {
  const cache = await caches.open(CACHE);
  const held = await cache.match(KEY);
  if (held && !fresh(held)) await cache.delete(KEY);
}
