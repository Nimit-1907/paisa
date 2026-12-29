import { describe, expect, it } from "vitest";

import {
  nextCalendarDay,
  rangeLabel,
  recordsWindow,
} from "@/lib/records-window";

describe("recordsWindow", () => {
  it("is the month on screen when no dates are set", () => {
    expect(
      recordsWindow({ year: 2026, month: 12, timeZone: "Asia/Kolkata" }),
    ).toEqual({
      mode: "month",
      startsAt: "2026-11-30T18:30:00.000Z",
      endsAt: "2026-12-31T18:30:00.000Z",
    });
  });

  it("becomes the range when a date is set, whatever the month", () => {
    expect(
      recordsWindow({
        year: 2026,
        month: 12,
        timeZone: "Asia/Kolkata",
        from: "2026-09-01",
        to: "2026-12-28",
      }),
    ).toEqual({
      mode: "range",
      startsAt: "2026-08-31T18:30:00.000Z",
      // The whole of the 28th, up to local midnight on the 29th.
      endsAt: "2026-12-28T18:30:00.000Z",
    });
  });

  it("leaves an open end open", () => {
    const since = recordsWindow({
      year: 2026,
      month: 12,
      timeZone: "UTC",
      from: "2026-09-01",
    });
    expect(since).toMatchObject({ mode: "range", endsAt: null });

    const until = recordsWindow({
      year: 2026,
      month: 12,
      timeZone: "UTC",
      to: "2026-09-30",
    });
    expect(until).toMatchObject({ mode: "range", startsAt: null });
  });
});

describe("nextCalendarDay", () => {
  it("crosses month and year ends", () => {
    expect(nextCalendarDay("2026-02-28")).toBe("2026-03-01");
    expect(nextCalendarDay("2026-12-31")).toBe("2027-01-01");
  });
});

describe("rangeLabel", () => {
  const today = "2026-12-28";

  it("names a range within this year without years", () => {
    expect(rangeLabel("2026-09-01", "2026-12-28", today)).toBe(
      "1 Sep to 28 Dec",
    );
  });

  it("names a single day once", () => {
    expect(rangeLabel("2026-12-27", "2026-12-27", today)).toBe("27 Dec");
  });

  it("adds years when the range crosses one", () => {
    expect(rangeLabel("2025-11-01", "2026-01-31", today)).toBe(
      "1 Nov 2025 to 31 Jan 2026",
    );
  });

  it("says Since and Until for an open end", () => {
    expect(rangeLabel("2026-09-01", undefined, today)).toBe("Since 1 Sep");
    expect(rangeLabel(undefined, "2026-09-30", today)).toBe("Until 30 Sep");
  });
});
