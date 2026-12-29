import { afterEach, describe, expect, it, vi } from "vitest";

import { loadReplay } from "@/lib/load-replay";

const period = {
  from: "2026-12-01",
  to: "2026-12-31",
  kind: "expense",
} as const;
const rows = [{ on: "2026-12-01", categoryId: "a", total: "100" }];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A request nobody answers: it ends only when it is given up on. */
const hangs = (_url: string, init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal!.addEventListener("abort", () => reject(new Error("timeout")));
  });

function quickly() {
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(5));
}

describe("loadReplay", () => {
  it("asks again when the first request hangs", async () => {
    quickly();
    const fetch = vi
      .fn()
      .mockImplementationOnce(hangs)
      .mockResolvedValueOnce(Response.json(rows));
    vi.stubGlobal("fetch", fetch);
    await expect(loadReplay(period)).resolves.toEqual(rows);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("gives up after the second, so the button does not wait for good", async () => {
    quickly();
    const fetch = vi.fn().mockImplementation(hangs);
    vi.stubGlobal("fetch", fetch);
    await expect(loadReplay(period)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
