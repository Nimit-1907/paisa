import type { Locator } from "@playwright/test";

/**
 * A finger that comes down on it, slides off and stays down past the time.
 * Real touches: only those keep sending their moves to the button.
 */
export async function slideOff(button: Locator) {
  const box = (await button.boundingBox())!;
  const client = await button.page().context().newCDPSession(button.page());
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: at === undefined ? [] : [{ x, y: at }],
    });
  await touch("touchStart", y);
  await touch("touchMove", y - 60);
  await touch("touchMove", y - 140);
  await button.page().waitForTimeout(1200);
  await touch("touchEnd");
  await client.detach();
}

/** Holds a "Hold to delete" button until it has filled. */
export async function hold(button: Locator) {
  await button.click({ delay: 1100 });
}
