import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { askAgain, READ_FUNCTIONS } from "./ask-again";

const REST = "http://localhost:54321/rest/v1";
const answer = (status: number) => new Response("{}", { status });

describe("askAgain", () => {
  const fetched = vi.fn<typeof fetch>();
  const warn = vi.spyOn(console, "warn");
  beforeEach(() => {
    vi.stubGlobal("fetch", fetched);
    warn.mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetched.mockReset();
    warn.mockReset();
  });

  it("asks once when the answer comes, a refusal included", async () => {
    for (const status of [200, 401, 404, 500, 504]) {
      fetched.mockReset().mockResolvedValue(answer(status));
      expect((await askAgain(`${REST}/accounts`)).status).toBe(status);
      expect(fetched).toHaveBeenCalledTimes(1);
    }
  });

  it.each([
    ["a table", "/accounts?note=ilike.secret", undefined],
    [
      "a function that reads",
      "/rpc/category_totals",
      { method: "POST", body: "{}" },
    ],
  ])("asks %s again, the same way", async (_, path, init) => {
    fetched.mockResolvedValueOnce(answer(502)).mockResolvedValue(answer(200));
    expect((await askAgain(REST + path, init)).status).toBe(200);
    expect(fetched.mock.calls).toEqual([
      [REST + path, init],
      // The signal is what stops Next answering from memory.
      [REST + path, { ...init, signal: expect.any(AbortSignal) }],
    ]);
    expect(warn.mock.calls.flat().join(" ")).not.toContain("secret");
  });

  it("does not wait on the copy Next keeps of a failed answer", async () => {
    const failed = answer(502);
    failed.clone();
    fetched.mockResolvedValueOnce(failed).mockResolvedValue(answer(200));
    expect((await askAgain(`${REST}/accounts`)).status).toBe(200);
  });

  it("asks again when the connection drops", async () => {
    fetched
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValue(answer(200));
    expect((await askAgain(`${REST}/accounts`)).status).toBe(200);
  });

  it("gives the second answer, whatever it is", async () => {
    fetched.mockImplementation(async () => answer(502));
    expect((await askAgain(`${REST}/accounts`)).status).toBe(502);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["a new row", `${REST}/transactions`, "POST"],
    ["a changed row", `${REST}/transactions?id=eq.1`, "PATCH"],
    ["a deleted row", `${REST}/transactions?id=eq.1`, "DELETE"],
    ["a function that writes", `${REST}/rpc/record_debt`, "POST"],
    ["signing in", "http://localhost:54321/auth/v1/token", "POST"],
  ])("never sends %s twice", async (_, url, method) => {
    fetched.mockResolvedValue(answer(502));
    expect((await askAgain(url, { method })).status).toBe(502);
    fetched.mockRejectedValue(new TypeError("fetch failed"));
    await expect(askAgain(url, { method })).rejects.toThrow("fetch failed");
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("does not ask again for someone who has left", async () => {
    const signal = AbortSignal.abort();
    fetched.mockRejectedValue(new DOMException("gone", "AbortError"));
    await expect(askAgain(`${REST}/accounts`, { signal })).rejects.toThrow();
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

describe("READ_FUNCTIONS", () => {
  const folder = join(process.cwd(), "supabase/migrations");
  const sql = readdirSync(folder)
    .sort()
    .map((file) => readFileSync(join(folder, file), "utf8"))
    .join("\n");

  it.each(READ_FUNCTIONS)("%s cannot write", (name) => {
    // What stands between the name and the body of its newest definition.
    const definitions = [
      ...sql.matchAll(
        new RegExp(
          `create (?:or replace )?function public\\.${name}\\s*\\(([\\s\\S]*?)\\bas \\$`,
          "gi",
        ),
      ),
    ];
    expect(definitions.at(-1)?.[1]).toMatch(/\bstable\b/i);
  });
});
