import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readAgain } from "./read-again";

describe("readAgain", () => {
  const warn = vi.spyOn(console, "warn");
  beforeEach(() => void warn.mockImplementation(() => undefined));
  afterEach(() => void warn.mockReset());

  it("asks once when the answer comes", async () => {
    const read = vi.fn().mockResolvedValue(1);
    await expect(readAgain(read)).resolves.toBe(1);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("asks again after one failure", async () => {
    const read = vi
      .fn()
      .mockRejectedValueOnce(new Error("upstream"))
      .mockResolvedValue(2);
    await expect(readAgain(read)).resolves.toBe(2);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.flat().join(" ")).not.toContain("upstream");
  });

  it("gives up after the second, with the second's reason", async () => {
    const read = vi
      .fn()
      .mockRejectedValueOnce(new Error("first"))
      .mockRejectedValueOnce(new Error("second"));
    await expect(readAgain(read)).rejects.toThrow("second");
    expect(read).toHaveBeenCalledTimes(2);
  });
});
