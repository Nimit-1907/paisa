import { describe, expect, it, vi } from "vitest";

import { deliver } from "./deliver";
import type { Reminder } from "./message";

const device = (id: string) => ({ id, endpoint: id, p256dh: "k", auth: "a" });
const reminder = (user: string, devices: string[]): Reminder => ({
  user_id: user,
  due_on: "2027-01-05",
  seconds_left: 900,
  currency_symbol: "₹",
  decimal_places: 2,
  bills: [{ kind: "rule", id: "r", name: "Rent", amount: "100" }],
  devices: devices.map(device),
});
const refuse = (statusCode: number) =>
  Promise.reject(Object.assign(new Error("no"), { statusCode }));

describe("deliver", () => {
  it("counts a person as told when one device got it", async () => {
    const result = await deliver([reminder("a", ["old", "new"])], (to) =>
      to.id === "old" ? refuse(410) : Promise.resolve(),
    );
    expect(result).toEqual({
      sent: [{ user_id: "a", due_on: "2027-01-05" }],
      gone: ["old"],
      failed: [],
    });
  });

  it("leaves a failed one to be tried again, and keeps the device", async () => {
    const result = await deliver([reminder("a", ["one"])], () => refuse(500));
    expect(result).toEqual({ sent: [], gone: [], failed: ["500"] });
  });

  it("names a fault of our own", async () => {
    const { failed } = await deliver([reminder("a", ["one"])], () =>
      Promise.reject(new TypeError("https://push.example/secret")),
    );
    expect(failed).toEqual(["TypeError"]);
  });

  it("one person's failure does not stop the next", async () => {
    const push = vi.fn((to: { id: string }) =>
      to.id === "x" ? Promise.reject(new Error("offline")) : Promise.resolve(),
    );
    const { sent } = await deliver(
      [reminder("a", ["x"]), reminder("b", ["y"])],
      push,
    );
    expect(sent).toEqual([{ user_id: "b", due_on: "2027-01-05" }]);
    expect(push).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      900,
    );
  });

  it("nobody to send to is not sent", async () => {
    const none = { ...reminder("a", []), devices: null };
    expect((await deliver([none], () => Promise.resolve())).sent).toEqual([]);
  });
});
