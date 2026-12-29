import { dateFormat } from "@/lib/date-format";
import { dayDifference } from "@/lib/recurrence";

const DAY = dateFormat({
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** "Today", "Yesterday", "Tomorrow", or "Sun 20 Dec". Both `yyyy-mm-dd`. */
export function dayName(day: string, today: string): string {
  const away = dayDifference(today, day);
  if (away === 0) return "Today";
  if (away === -1) return "Yesterday";
  if (away === 1) return "Tomorrow";
  return DAY.format(new Date(`${day}T00:00:00Z`)).replace(",", "");
}
