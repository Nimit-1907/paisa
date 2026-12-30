import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/**
 * Space is a multiple of 4px, or 2px to nudge text. The rule is in
 * docs/design-system.md. Lines, chart bars and sizes are not space.
 */

const SPACE =
  /(?<![\w-])-?(?:[pm][xytblrse]?|gap(?:-[xy])?|space-[xy])-(\d+(?:\.\d+)?|px|\[-?[\d.]+(?:px|rem)\])(?![\w/.-])/g;

/** Each of these has a reason a round number would not serve. */
const ALLOWED: Record<string, string[]> = {
  // Between the bars of a chart, as many as the month has days.
  "src/components/shared/bar-strip.tsx": ["gap-[3px]"],
  "src/components/home/month-ribbon.tsx": ["gap-[3px]"],
  "src/components/analysis/period-bars.tsx": ["gap-[3px]"],
  "src/app/dev/style-guide/style-guide.tsx": ["gap-[3px]"],
  // Centres today's 2px line on its day.
  "src/components/budgets/budget-list.tsx": ["-ml-px"],
  // Centres an 11px dot on the first line of its text.
  "src/app/(app)/recurring/[id]/page.tsx": ["mt-[7px]"],
  // Centres a 24px line in the note's 44px field.
  "src/components/records/record-sheet.tsx": ["py-2.5"],
};

function toPixels(value: string): number {
  if (value === "px") return 1;
  if (!value.startsWith("[")) return Number(value) * 4;
  return Number.parseFloat(value.slice(1)) * (value.endsWith("rem]") ? 16 : 1);
}

function offGrid(source: string): string[] {
  return [...source.matchAll(SPACE)]
    .filter((match) => {
      const pixels = Math.abs(toPixels(match[1]!));
      return pixels % 4 !== 0 && pixels !== 2;
    })
    .map((match) => match[0]);
}

/** Without the lines that are only a comment. */
function code(path: string): string {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\/?\*)/.test(line))
    .join("\n");
}

describe("spacing", () => {
  it("finds what is off the grid and passes what is on it", () => {
    expect(offGrid("gap-1.5 lg:px-2.5 mt-[18px] -my-2.5 gap-2.5!")).toEqual([
      "gap-1.5",
      "px-2.5",
      "mt-[18px]",
      "-my-2.5",
      "gap-2.5",
    ]);
    expect(offGrid("p-4 mt-0.5 gap-[52px] space-y-2 h-3.5 top-1.5")).toEqual(
      [],
    );
  });

  it("keeps every screen on the 4px grid", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith(".tsx"))
      .map((path) => `src/${path}`);
    expect(files.length).toBeGreaterThan(100);

    const found = files.flatMap((path) =>
      offGrid(code(path))
        .filter((name) => !ALLOWED[path]?.includes(name))
        .map((name) => `${path}: ${name}`),
    );
    expect(found).toEqual([]);
  });
});
