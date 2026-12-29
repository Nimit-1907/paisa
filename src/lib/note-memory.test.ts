import { describe, expect, it } from "vitest";

import {
  matchingNotes,
  type NoteMemory,
  rememberedCategory,
  usualNote,
  onePerNote,
} from "./note-memory";

const memory: NoteMemory[] = [
  { note: "Petrol for the bike", type: "expense", categoryId: "travel" },
  { note: "Rent", type: "expense", categoryId: "home" },
  { note: "Rent", type: "income", categoryId: "property" },
  { note: "Petrol", type: "expense", categoryId: "car" },
  { note: "Gym", type: "expense", categoryId: "closed" },
  { note: "To savings", type: "transfer", categoryId: null },
];
const open = ["travel", "home", "property", "car"];
const pick = (typed: string, type: NoteMemory["type"] = "expense") =>
  rememberedCategory(typed, type, memory, open);

describe("the category a note remembers", () => {
  it("takes the same words over a longer note that starts with them", () => {
    expect(pick("petrol")).toBe("car");
    expect(pick("  PETROL ")).toBe("car");
  });
  it("takes the most used note that starts the way this one does", () => {
    expect(pick("petr")).toBe("travel");
  });
  it("waits for three letters", () => {
    expect(pick("pe")).toBeNull();
  });
  it("keeps expense and income apart", () => {
    expect(pick("rent")).toBe("home");
    expect(pick("rent", "income")).toBe("property");
  });
  it("never picks a category that is closed, or one for a transfer", () => {
    expect(pick("gym")).toBeNull();
    expect(pick("to savings", "transfer")).toBeNull();
  });
});

describe("earlier notes offered while typing", () => {
  it("offers what contains the words, never the note already written", () => {
    expect(
      matchingNotes("petrol", "expense", memory).map((m) => m.note),
    ).toEqual(["Petrol for the bike"]);
    expect(matchingNotes("", "expense", memory)).toEqual([]);
  });
});

describe("what a repeated spend is called", () => {
  it("is the note most of them have, as last written", () => {
    expect(usualNote(["Chai", "chai ", null])).toBe("Chai");
  });
  it("is nothing when there is no clear one", () => {
    expect(usualNote(["Dinner", "Lunch"])).toBeNull();
    expect(usualNote([null, null, "Chai"])).toBeNull();
    expect(usualNote([])).toBeNull();
  });
});

describe("onePerNote", () => {
  const chip = (note: string | null, amount: string, categoryId = "food") => ({
    note,
    amount,
    categoryId,
  });

  it("keeps one chai, at the price paid most", () => {
    const kept = onePerNote([
      chip("Chai", "2000"),
      chip("chai ", "1500"),
      chip("Auto", "8000", "travel"),
    ]);
    expect(kept.map((quick) => quick.amount)).toEqual(["2000", "8000"]);
  });

  it("leaves chips with no name of their own, and the same word elsewhere", () => {
    const all = [
      chip(null, "2000"),
      chip(null, "1500"),
      chip("Gift", "100"),
      chip("Gift", "100", "family"),
    ];
    expect(onePerNote(all)).toEqual(all);
  });
});
