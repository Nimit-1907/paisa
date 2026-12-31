import { expect, test, type Page } from "@playwright/test";

import { signIn } from "./sign-in";

/**
 * The switch, and what the worker does with a message. The push service
 * itself is Google's, so its address is made up here; who is sent what is
 * supabase/tests/bill-reminders.test.sql.
 *
 * Needs the server to have VAPID keys (docs/reminders.md): without them there
 * is no switch, and these are skipped.
 */
const ADDRESS = `https://fcm.googleapis.com/fcm/send/e2e-${Date.now()}`;

// The full browser: the small headless one refuses every notification.
test.use({ channel: "chromium" });

async function fakePushService(page: Page) {
  await page.addInitScript((address) => {
    const KEY = "e2e-subscribed";
    const made = () => ({
      endpoint: address,
      toJSON: () => ({
        keys: { p256dh: "k".repeat(87), auth: "a".repeat(22) },
      }),
      unsubscribe: () => {
        localStorage.removeItem(KEY);
        return Promise.resolve(true);
      },
    });
    Object.assign(PushManager.prototype, {
      subscribe: () => {
        localStorage.setItem(KEY, "1");
        return Promise.resolve(made());
      },
      getSubscription: () =>
        Promise.resolve(localStorage.getItem(KEY) ? made() : null),
    });
  }, ADDRESS);
}

const toggle = (page: Page) =>
  page.getByRole("switch", { name: /Bill reminders/ });

async function openSettings(page: Page) {
  await signIn(page, "/settings");
  await expect(page.getByText("Haptic feedback")).toBeVisible();
  test.skip((await toggle(page).count()) === 0, "The server has no VAPID keys");
}

test("reminders turn on, stay on, and turn off", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await fakePushService(page);
  await openSettings(page);

  await expect(toggle(page)).toBeEnabled();
  await expect(toggle(page)).not.toBeChecked();
  await toggle(page).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(toggle(page)).toBeChecked();

  await page.reload();
  await expect(toggle(page)).toBeChecked();

  // Someone else signing in here did not ask for them.
  await page.evaluate(() => localStorage.setItem("paisa-reminders", "another"));
  await page.reload();
  await expect(toggle(page)).toBeEnabled();
  await expect(toggle(page)).not.toBeChecked();

  await toggle(page).click();
  await expect(toggle(page)).toBeChecked();
  await expect(toggle(page)).not.toHaveAttribute("aria-busy");
  await toggle(page).click();
  await expect(toggle(page)).not.toBeChecked();
  await expect(toggle(page)).not.toHaveAttribute("aria-busy");
  await page.reload();
  await expect(toggle(page)).toBeEnabled();
  await expect(toggle(page)).not.toBeChecked();
});

test("a blocked phone is told where to change it", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { get: () => "denied" });
  });
  await openSettings(page);
  await expect(page.getByText(/Notifications are blocked/)).toBeVisible();
  await expect(toggle(page)).toBeDisabled();
});

test("the worker shows what it is sent", async ({ page, context, baseURL }) => {
  await context.grantPermissions(["notifications"]);
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      const id = registrations[0]?.registrationId;
      if (id) resolve(id);
    });
  });
  await cdp.send("ServiceWorker.enable");
  await page.goto("/login");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const registrationId = await registered;

  const shown = () =>
    page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return (await ready.getNotifications()).map((one) => ({
        title: one.title,
        body: one.body,
        path: one.data.path as string,
      }));
    });
  const deliver = (data: string) =>
    cdp.send("ServiceWorker.deliverPushMessage", {
      origin: new URL(baseURL!).origin,
      registrationId,
      data,
    });

  const rent = {
    title: "Rent ₹12,000 is due tomorrow",
    body: "Paisa will record it tomorrow",
    path: "/recurring/1",
  };
  await deliver(JSON.stringify({ ...rent, tag: "bills-2027-01-05" }));
  await expect.poll(shown).toEqual([rent]);

  // Sent twice, shown once.
  await deliver(JSON.stringify({ ...rent, tag: "bills-2027-01-05" }));
  await page.waitForTimeout(500);
  expect(await shown()).toHaveLength(1);

  // Never silent, or the browser takes the permission back.
  await deliver("not json");
  await expect
    .poll(async () => (await shown()).map((one) => one.title))
    .toContain("You have a bill due tomorrow");
});

test("nobody can set reminders off from outside", async ({ request }) => {
  const send = (headers: Record<string, string>) =>
    request.post("/api/reminders", { headers }).then((reply) => reply.status());
  expect(await send({})).toBe(401);
  expect(await send({ authorization: "Bearer guess" })).toBe(401);
  // 503 where there are no keys: nothing is asked, let alone sent.
  expect([401, 503]).toContain(
    await send({ authorization: `Bearer ${"0".repeat(64)}` }),
  );
});
