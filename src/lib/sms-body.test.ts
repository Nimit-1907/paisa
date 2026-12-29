import { describe, expect, it } from "vitest";

import { readCapped, readSmsBody } from "@/lib/sms-body";

describe("readSmsBody", () => {
  it("takes the message and sender out of a forwarder's JSON", async () => {
    expect(
      await readSmsBody(
        '{"from":"VM-HDFCBK","text":"Rs.450 debited"}',
        "application/json",
      ),
    ).toEqual({ text: "Rs.450 debited", sender: "VM-HDFCBK" });
  });

  it("knows the other names apps give the message", async () => {
    expect(
      (await readSmsBody('{"msg":"Rs.9 debited"}', "application/json"))?.text,
    ).toBe("Rs.9 debited");
  });

  it("reads a form, as Shortcuts sends one", async () => {
    expect(
      await readSmsBody(
        "message=Rs.450%20debited&sender=HDFC",
        "application/x-www-form-urlencoded",
      ),
    ).toEqual({ text: "Rs.450 debited", sender: "HDFC" });
  });

  it("takes plain text sent as a form as the message", async () => {
    expect(
      (await readSmsBody("Rs.5 debited", "application/x-www-form-urlencoded"))
        ?.text,
    ).toBe("Rs.5 debited");
  });

  it("takes plain text as the message", async () => {
    expect(await readSmsBody("Rs.450 debited", "text/plain")).toEqual({
      text: "Rs.450 debited",
      sender: null,
    });
  });

  it("has nothing in an empty post or JSON without a message", async () => {
    expect(await readSmsBody("  ", "text/plain")).toBeNull();
    expect(await readSmsBody('{"foo":1}', "application/json")).toBeNull();
  });

  it("reads the form an iPhone Shortcut sends", async () => {
    const form = new FormData();
    form.set("text", "Rs.450 debited at A&B");
    form.set("from", "HDFC");
    const sent = new Response(form);
    expect(
      await readSmsBody(await sent.text(), sent.headers.get("content-type")),
    ).toEqual({ text: "Rs.450 debited at A&B", sender: "HDFC" });
  });

  it("refuses a form with no message or a broken one", async () => {
    const form = new FormData();
    form.set("other", "1");
    const sent = new Response(form);
    expect(
      await readSmsBody(await sent.text(), sent.headers.get("content-type")),
    ).toBeNull();
    expect(
      await readSmsBody("nonsense", "multipart/form-data; boundary=x"),
    ).toBeNull();
    expect(
      await readSmsBody("foo=1&bar=2", "application/x-www-form-urlencoded"),
    ).toBeNull();
  });

  it("keeps & and = in plain text sent as a form", async () => {
    const type = "application/x-www-form-urlencoded";
    const sms = "Rs.5 debited at A&B. Ref=123456";
    expect((await readSmsBody(sms, type))?.text).toBe(sms);
    expect((await readSmsBody(encodeURIComponent(sms), type))?.text).toBe(sms);
  });
});

describe("readCapped", () => {
  const stream = (...parts: string[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of parts)
          controller.enqueue(new TextEncoder().encode(part));
        controller.close();
      },
    });

  it("reads a body up to the limit and gives up past it", async () => {
    expect(await readCapped(stream("Rs.5 ", "₹"), 8)).toBe("Rs.5 ₹");
    expect(await readCapped(stream("12345", "6789"), 8)).toBeNull();
    expect(await readCapped(null, 8)).toBe("");
  });
});
