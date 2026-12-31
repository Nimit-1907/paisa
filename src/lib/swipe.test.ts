import { describe, expect, it } from "vitest";

import {
  dragSwipe,
  settleSwipe,
  SWIPE_ACTION_WIDTH,
  SWIPE_STRETCH,
  swipeSlot,
} from "./swipe";

const W = SWIPE_ACTION_WIDTH;

describe("settleSwipe", () => {
  it("parks one action open past half its width", () => {
    expect(settleSwipe(W / 2 + 1, { left: 1, right: 1 })).toBe(W);
    expect(settleSwipe(-(W / 2 + 1), { left: 1, right: 1 })).toBe(-W);
  });

  it("falls back closed short of half", () => {
    expect(settleSwipe(W / 2 - 1, { left: 1, right: 1 })).toBe(0);
  });

  it("parks two actions at twice the width", () => {
    expect(settleSwipe(W + 10, { left: 2, right: 1 })).toBe(2 * W);
    expect(settleSwipe(-(W + 10), { left: 2, right: 1 })).toBe(-W);
  });

  it("never opens a side that has nothing in it", () => {
    expect(settleSwipe(W * 2, { left: 0, right: 1 })).toBe(0);
  });
});

describe("dragSwipe", () => {
  const both = { left: 1, right: 1 };

  it("follows the finger, and a little past the button", () => {
    expect(dragSwipe(0, -40, both)).toBe(-40);
    expect(dragSwipe(0, 300, both)).toBe(W + SWIPE_STRETCH);
  });

  it("stays put on a side that has nothing in it", () => {
    expect(dragSwipe(0, 60, { left: 0, right: 1 })).toBe(0);
  });

  it("closes an open row without opening its other side", () => {
    expect(dragSwipe(-W, 200, both)).toBe(0);
    expect(dragSwipe(W, -200, both)).toBe(0);
  });
});

describe("swipeSlot", () => {
  it("shares what is uncovered between the buttons", () => {
    expect(swipeSlot(W, 2, 1)).toMatchObject({ at: W / 2, middle: W / 4 });
    expect(swipeSlot(2 * W, 2, 1)).toEqual({ at: W, middle: W / 2, size: 1 });
  });

  it("stretches past the end and is tucked away when closed", () => {
    expect(swipeSlot(W + 20, 1, 0)).toEqual({
      at: 0,
      middle: W / 2 + 10,
      size: 1,
    });
    // A row pulled the other way uncovers nothing on this side.
    expect(swipeSlot(-40, 1, 0)).toEqual({ at: 0, middle: 0, size: 0.6 });
  });
});
