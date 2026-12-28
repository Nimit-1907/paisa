import { daysInMonth } from "@/lib/recurrence";

/**
 * The next day a card's bill falls due, on or after `today` (`yyyy-mm-dd`).
 * A due day past the end of a short month lands on its last day: due on the
 * 31st is due on 28 February.
 */
export function nextDueDate(dueDay: number, today: string): string {
  let year = Number(today.slice(0, 4));
  let month = Number(today.slice(5, 7));
  const date = Number(today.slice(8, 10));

  const on = (y: number, m: number) =>
    `${y}-${String(m).padStart(2, "0")}-${String(
      Math.min(dueDay, daysInMonth(y, m)),
    ).padStart(2, "0")}`;

  if (date <= Math.min(dueDay, daysInMonth(year, month))) {
    return on(year, month);
  }
  month += 1;
  if (month === 13) {
    month = 1;
    year += 1;
  }
  return on(year, month);
}
