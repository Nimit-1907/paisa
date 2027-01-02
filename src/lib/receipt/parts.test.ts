import { describe, expect, it } from "vitest";

import {
  amountsAtTheRight,
  figureSeenIn,
  headerTop,
  isCentred,
  nameEnd,
  nameStart,
  theirLine,
  withoutStatusBar,
  withUnsigned,
  type ReadLine,
} from "./parts";

const WIDTH = 1080;
const HEIGHT = 2340;

/** A line of words, each given with where it starts and ends across. */
function line(y: number, ...words: [string, number, number][]): ReadLine {
  return {
    text: words.map(([text]) => text).join(" "),
    words: words.map(([text, x0, x1]) => ({
      text,
      box: { x0, y0: y, x1, y1: y + 30 },
    })),
  };
}

const tops = (lines: ReadLine[], headerEnd = 0) =>
  amountsAtTheRight(lines, WIDTH, HEIGHT, headerEnd).map((box) => box.y0 + 4);

describe("amountsAtTheRight", () => {
  it("finds each place the amount is printed, top to bottom", () => {
    expect(
      tops([
        line(746, ["XXXX1234", 210, 400], ["₹450", 930, 1019]),
        line(412, ["Asha", 210, 300], ["2450", 930, 1019]),
      ]),
    ).toEqual([412, 746]);
  });

  it("does not take the battery in the status bar for an amount", () => {
    const amount = line(412, ["450", 930, 1019]);
    expect(tops([line(34, ["83", 990, 1036]), amount])).toEqual([412]);
    expect(tops([line(150, ["83", 990, 1036]), amount], 264)).toEqual([412]);
  });

  it("leaves a wide amount across the middle to the tall line", () => {
    expect(tops([line(457, ["1,05,000", 240, 850])])).toEqual([]);
  });

  it("leaves out figures elsewhere on a line, and words", () => {
    expect(
      tops([line(412, ["450", 420, 500]), line(500, ["Details", 930, 1019])]),
    ).toEqual([]);
  });
});

describe("isCentred", () => {
  const tall = { x0: 0, y0: 400, x1: 1080, y1: 520 };

  it("is not one when it is the row the amount at the right is in", () => {
    expect(isCentred(tall, [{ x0: 432, y0: 430, x1: 1023, y1: 470 }])).toBe(
      false,
    );
  });

  it("is one when it stands on a row of its own", () => {
    expect(isCentred(tall, [{ x0: 432, y0: 900, x1: 1023, y1: 940 }])).toBe(
      true,
    );
    expect(isCentred(tall, [])).toBe(true);
  });
});

describe("withoutStatusBar", () => {
  const texts = (...lines: ReadLine[]) =>
    withoutStatusBar(lines, HEIGHT).map(({ text }) => text);

  it("drops the phone's clock, and only at the top", () => {
    expect(
      texts(
        line(34, ["9:41", 40, 120], ["AM", 130, 170], ["83", 990, 1036]),
        line(900, ["7:42", 40, 120], ["pm", 130, 170]),
      ),
    ).toEqual(["7:42 pm"]);
  });

  it("keeps what a picture without a status bar starts with", () => {
    expect(
      texts(
        line(20, ["Asha", 40, 120]),
        line(
          60,
          ["7:42", 40, 120],
          ["pm,", 130, 170],
          ["28 Dec 2026", 180, 400],
        ),
      ),
    ).toHaveLength(2);
  });
});

describe("theirLine", () => {
  const read = (...texts: string[]) =>
    theirLine(texts.map((text) => ({ text, words: [] })));

  it("is the heading, whichever way the money went", () => {
    expect(read("To Asha Test", "From: ME", "To: ASHA TEST")).toBe(
      "To Asha Test",
    );
    expect(read("From Asha Test", "To: ME", "From: ASHA TEST")).toBe(
      "From Asha Test",
    );
  });

  it("is the person paid when there is only the list", () => {
    expect(read("From: ME", "To: ASHA TEST")).toBe("To: ASHA TEST");
    expect(read("From: ASHA TEST")).toBe("From: ASHA TEST");
  });

  it("is never advice", () => {
    expect(read("To avoid fraud, never share your PIN")).toBe("");
    expect(read("To avoid fraud, never share it", "To rahul")).toBe("To rahul");
    expect(read("To avoid fraud never share your PIN")).toBe("");
    expect(read("Completed")).toBe("");
  });

  it("is a name in small letters", () => {
    expect(read("To rahul kumar sharma")).toBe("To rahul kumar sharma");
    expect(read("To shri ganesh kirana store")).toBe(
      "To shri ganesh kirana store",
    );
  });
});

describe("figureSeenIn", () => {
  const row = { x0: 400, y0: 350, x1: 1005, y1: 400 };
  const seen = (text: string) =>
    figureSeenIn(
      [
        {
          text,
          words: [{ text, box: { x0: 900, y0: 356, x1: 1001, y1: 389 } }],
        },
      ],
      row,
    );

  it("is the figure on the row, whatever became of its sign", () => {
    expect(seen("3450")).toBe("3450");
    expect(seen("₹1,450.50")).toBe("₹1,450.50");
  });

  it("is nothing for a misreading or another row", () => {
    expect(seen("s10]0")).toBeNull();
    expect(figureSeenIn([], row)).toBeNull();
  });
});

describe("withUnsigned", () => {
  it("lets a button read as a figure pass once two places agree", () => {
    // PhonePe's round Share button comes out as "<5".
    expect(withUnsigned(["40", "40"], ["<5"], false)).toEqual(["40", "40"]);
  });

  it("does not trust a single place beside a figure without a sign", () => {
    expect(withUnsigned(["10"], [null], false)).toEqual(["10", null]);
    expect(withUnsigned(["10"], ["450"], false)).toEqual(["10", null]);
    expect(withUnsigned([], ["450"], false)).toEqual([null]);
  });

  it("counts the same figure without its sign as the second place", () => {
    expect(withUnsigned(["450"], ["450"], false)).toEqual(["450", "450"]);
    expect(withUnsigned(["1,450"], ["%1,450", "<5"], false)).toEqual([
      "1,450",
      "1,450",
    ]);
  });

  it("does not take a longer figure for the same one", () => {
    // A cashback of 10 beside a payment of 210.
    expect(withUnsigned(["10"], ["210"], false)).toEqual(["10", null]);
  });

  it("still asks when a figure with its sign did not read", () => {
    expect(withUnsigned([null], ["450"], false)).toEqual([null, null]);
  });

  it("trusts a large amount on a line of its own", () => {
    expect(withUnsigned(["450"], ["5"], true)).toEqual(["450"]);
  });

  it("changes nothing when every figure had its sign", () => {
    expect(withUnsigned(["450"], [], false)).toEqual(["450"]);
    expect(withUnsigned([null, "10"], [], false)).toEqual([null, "10"]);
  });
});

describe("nameStart", () => {
  const amount = { x0: 432, y0: 408, x1: 1023, y1: 449 };

  it("starts past the round picture when there is one", () => {
    expect(
      nameStart(
        [line(412, ["(5)", 60, 150], ["ASHA", 210, 320], ["450", 930, 1019])],
        amount,
        WIDTH,
      ),
    ).toBe(194);
  });

  it("starts at the name when it is at the left edge", () => {
    expect(
      nameStart(
        [line(412, ["Om", 75, 120], ["Stores", 135, 260], ["450", 930, 1019])],
        amount,
        WIDTH,
      ),
    ).toBe(65);
  });
});

describe("nameEnd", () => {
  const amount = { x0: 432, y0: 408, x1: 1023, y1: 449 };

  it("stops short of the amount, with room for a sign that was not read", () => {
    expect(
      nameEnd(
        [line(412, ["ASHA", 210, 320], ["1,05,000", 800, 1019])],
        amount,
        WIDTH,
      ),
    ).toBe(759);
  });

  it("never runs on past where an amount can start", () => {
    expect(
      nameEnd(
        [line(412, ["ASHA", 210, 320], ["40", 960, 1019])],
        amount,
        WIDTH,
      ),
    ).toBe(831);
  });
});

describe("headerTop", () => {
  it("skips a status bar, and nothing on a shared picture without one", () => {
    expect(headerTop(273, 1080)).toBe(97);
    expect(headerTop(170, 1080)).toBe(0);
  });
});
