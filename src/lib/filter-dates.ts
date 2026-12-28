import { addDays } from "@/lib/recurrence";

/**
 * The date presets in the Filter sheet.
 *
 * Choosing dates shows that range instead of the month on screen (range
 * mode, see recordsWindow), so the presets are the spans people ask about:
 * the last week, this month and last, the last three months, this year.
 * Nothing ends after today: there are no records in the future to find.
 */
export type DatePreset = { label: string; from: string; to: string };

function firstOfMonth(day: string, monthsBack = 0): string {
  const [year, month] = day.split("-").map(Number);
  const total = year! * 12 + (month! - 1) - monthsBack;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

export function rangePresets(today: string): DatePreset[] {
  const thisMonth = firstOfMonth(today);
  const lastMonth = firstOfMonth(today, 1);

  return [
    { label: "Last 7 days", from: addDays(today, -6), to: today },
    { label: "This month", from: thisMonth, to: today },
    { label: "Last month", from: lastMonth, to: addDays(thisMonth, -1) },
    { label: "Last 3 months", from: firstOfMonth(today, 2), to: today },
    { label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
  ];
}
