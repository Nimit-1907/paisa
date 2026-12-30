/**
 * Which rows are being deleted, or coming back from an Undo, right now.
 *
 * A row also goes when a filter changes or another month opens, and then
 * nothing should fold. So whoever deletes says so, and `FoldRow` asks.
 */

/** Long enough for the server's answer and the refresh after it. */
const REMEMBER_MS = 10_000;
/** More than this at once is a list changing, not rows going. */
const MOST = 8;

const leaving = new Map<string, number>();
const returning = new Map<string, number>();

function note(where: Map<string, number>, ids: string[], now: number) {
  if (ids.length > MOST) return;
  for (const id of ids) where.set(id, now + REMEMBER_MS);
}

function all(where: Map<string, number>, ids: string[], now: number) {
  return ids.length > 0 && ids.every((id) => (where.get(id) ?? 0) > now);
}

function forget(where: Map<string, number>, ids: string[], now: number) {
  for (const id of ids) where.delete(id);
  for (const [id, until] of where) if (until <= now) where.delete(id);
}

/** Call before the rows are taken off the screen. */
export function willLeave(ids: string[], now = Date.now()): void {
  forget(returning, ids, now);
  note(leaving, ids, now);
}

/** Call before they are put back. */
export function willReturn(ids: string[], now = Date.now()): void {
  forget(leaving, ids, now);
  note(returning, ids, now);
}

export const isLeaving = (ids: string[], now = Date.now()) =>
  all(leaving, ids, now);
export const isReturning = (ids: string[], now = Date.now()) =>
  all(returning, ids, now);
