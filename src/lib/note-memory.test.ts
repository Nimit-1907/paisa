import { describe, expect, it } from "vitest";

import {
  matchingNotes,
  type NoteMemory,
  rememberedCategory,
  usualNote,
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
