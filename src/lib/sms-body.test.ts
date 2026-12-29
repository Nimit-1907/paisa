import { describe, expect, it } from "vitest";

import { readSmsBody } from "@/lib/sms-body";

describe("readSmsBody", () => {
  it("takes the message and sender out of a forwarder's JSON", () => {
    expect(
      readSmsBody(
        '{"from":"VM-HDFCBK","text":"Rs.450 debited"}',
        "application/json",
      ),
    ).toEqual({ text: "Rs.450 debited", sender: "VM-HDFCBK" });
  });

  it("knows the other names apps give the message", () => {
    expect(
      readSmsBody('{"msg":"Rs.9 debited"}', "application/json")?.text,
    ).toBe("Rs.9 debited");
  });

  it("reads a form, as Shortcuts sends one", () => {
    expect(
      readSmsBody(
        "message=Rs.450%20debited&sender=HDFC",
        "application/x-www-form-urlencoded",
      ),
    ).toEqual({ text: "Rs.450 debited", sender: "HDFC" });
  });

  it("takes plain text sent as a form as the message", () => {
    expect(
      readSmsBody("Rs.5 debited", "application/x-www-form-urlencoded")?.text,
    ).toBe("Rs.5 debited");
  });

  it("takes plain text as the message", () => {
    expect(readSmsBody("Rs.450 debited", "text/plain")).toEqual({
      text: "Rs.450 debited",
      sender: null,
    });
  });

  it("has nothing in an empty post or JSON without a message", () => {
    expect(readSmsBody("  ", "text/plain")).toBeNull();
    expect(readSmsBody('{"foo":1}', "application/json")).toBeNull();
  });
});
