import { describe, expect, it, vi } from "vitest";

import type { GroupBill } from "@/lib/queries/groups";

import {
  type KeptBill,
  newBill,
  onResumeBill,
  resumeBill,
  takeBill,
} from "./bill-form";

const kept = (editingId: string | null): KeptBill => ({
  form: newBill({ members: [], today: "2027-01-01", accountId: "" }),
  editing: editingId === null ? null : ({ id: editingId } as GroupBill),
  opened: "",
  error: null,
});

describe("a kept bill", () => {
  it("waits for its group's screen, and opens once", () => {
    const bill = kept(null);
    expect(resumeBill("goa", bill)).toBe("away");
    const other = vi.fn(() => true);
    onResumeBill("flat", other)();
    expect(other).not.toHaveBeenCalled();

    const show = vi.fn(() => true);
    const leave = onResumeBill("goa", show);
    expect(show).toHaveBeenCalledWith(bill);
    expect(takeBill("goa", null)).toBe(bill);
    expect(takeBill("goa", null)).toBeNull();
    leave();
  });

  it("opens on a screen that is already there", () => {
    const show = vi.fn(() => true);
    const leave = onResumeBill("goa", show);
    expect(resumeBill("goa", kept(null))).toBe("opened");
    expect(show).toHaveBeenCalledTimes(1);
    leave();
    expect(resumeBill("goa", kept(null))).toBe("away");
    takeBill("goa", null);
  });

  it("is never given to another bill", () => {
    resumeBill("goa", kept("dinner"));
    expect(takeBill("goa", "taxi")).toBeNull();
    expect(takeBill("goa", null)).toBeNull();
    expect(takeBill("flat", "dinner")).toBeNull();
    expect(takeBill("goa", "dinner")).not.toBeNull();
  });

  it("does not stay behind when another bill is open", () => {
    const leave = onResumeBill("goa", () => false);
    expect(resumeBill("goa", kept(null))).toBe("busy");
    expect(takeBill("goa", null)).toBeNull();
    leave();
  });
});
