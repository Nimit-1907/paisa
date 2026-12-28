import { describe, expect, it } from "vitest";

import {
  currentName,
  describeTimeZone,
  isTimeZone,
  listTimeZones,
  sameClockNow,
  searchTimeZones,
} from "@/lib/time-zones";

// A fixed instant: 28 Dec 2026, winter in the north, so no DST surprises.
const NOW = new Date("2026-12-28T06:00:00Z");

describe("currentName", () => {
  it("maps old names to the ones in use", () => {
    expect(currentName("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(currentName("Europe/Kiev")).toBe("Europe/Kyiv");
    expect(currentName("Asia/Dubai")).toBe("Asia/Dubai");
  });
});

describe("isTimeZone", () => {
  it("accepts IANA names and refuses anything else", () => {
    expect(isTimeZone("Asia/Kolkata")).toBe(true);
    expect(isTimeZone("Asia/Dubai")).toBe(true);
    expect(isTimeZone("America/Argentina/Buenos_Aires")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
    expect(isTimeZone("")).toBe(false);
  });
});

describe("describeTimeZone", () => {
  it("names the city, the region and the offset", () => {
    expect(describeTimeZone("Asia/Kolkata", NOW)).toEqual({
      id: "Asia/Kolkata",
      city: "Kolkata",
      region: "Asia",
      offset: "GMT+5:30",
    });
  });

  it("reads underscores and nested names as words", () => {
    expect(describeTimeZone("America/Argentina/Buenos_Aires", NOW).city).toBe(
      "Buenos Aires",
    );
  });

  it("writes UTC as GMT", () => {
    expect(describeTimeZone("UTC", NOW).offset).toBe("GMT");
  });
});

describe("listTimeZones", () => {
  it("lists renamed zones by their current name, once", () => {
    const zones = listTimeZones("Asia/Calcutta");
    expect(zones).toContain("Asia/Dubai");
    expect(zones).toContain("Asia/Kolkata");
    expect(zones).not.toContain("Asia/Calcutta");
    expect(new Set(zones).size).toBe(zones.length);
  });

  it("keeps a saved zone the runtime does not list", () => {
    expect(listTimeZones("America/Indiana/Indianapolis")).toContain(
      "America/Indiana/Indianapolis",
    );
  });
});

describe("searchTimeZones", () => {
  it("finds a zone by city, region or offset", () => {
    expect(searchTimeZones("dubai", NOW)[0]?.id).toBe("Asia/Dubai");
    expect(searchTimeZones("new york", NOW)[0]?.id).toBe("America/New_York");
    expect(
      searchTimeZones("+5:30", NOW).map((zone) => zone.id),
    ).toContain("Asia/Kolkata");
  });

  it("puts a city that starts with the query first", () => {
    const ids = searchTimeZones("lon", NOW).map((zone) => zone.id);
    expect(ids[0]).toBe("Europe/London");
  });
});

describe("sameClockNow", () => {
  it("treats two names for one clock as the same zone", () => {
    expect(sameClockNow("Asia/Calcutta", "Asia/Kolkata", NOW)).toBe(true);
  });

  it("tells different clocks apart", () => {
    expect(sameClockNow("Asia/Dubai", "Asia/Kolkata", NOW)).toBe(false);
  });
});
