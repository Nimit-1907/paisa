import { describe, expect, it } from "vitest";

import { toastText } from "./toast";

describe("toastText", () => {
  it("drops the last full stop and keeps the ones between sentences", () => {
    expect(toastText("Could not save that. Check your connection.")).toBe(
      "Could not save that. Check your connection",
    );
    expect(toastText("Record deleted")).toBe("Record deleted");
  });

  it("leaves an ellipsis alone", () => {
    expect(toastText("Working...")).toBe("Working...");
  });
});
