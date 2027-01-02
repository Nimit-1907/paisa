import { removeReminderDevice, saveReminderDevice } from "@/actions/reminders";
import { type ActionResult, fail, ok } from "@/lib/action-result";

/**
 * Whose reminders this browser asked for. The browser keeps its own
 * subscription through a sign-out, so without a name the next person to
 * sign in here would look as if they had turned reminders on.
 */
const OWNER_KEY = "paisa-reminders";
const READY_MS = 10_000;

export type ReminderState =
  | "on"
  | "off"
  /** Refused, in the browser or the phone's settings. */
  | "blocked"
  /** An iPhone only allows it from the home screen. */
  | "install"
  | "unsupported";

const supported = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

function owner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

function setOwner(userId: string | null) {
  try {
    if (userId) localStorage.setItem(OWNER_KEY, userId);
    else localStorage.removeItem(OWNER_KEY);
  } catch {
    // Private mode: they work until the next sign-in, then ask again.
  }
}

/** The worker, or an error: `ready` alone waits for ever without one. */
async function worker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js");
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error("No worker")), READY_MS),
    ),
  ]);
}

function keyBytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const plain = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(plain, (letter) => letter.charCodeAt(0));
}

async function subscribe(publicKey: string): Promise<PushSubscription> {
  const { pushManager } = await worker();
  const options = {
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  };
  try {
    // Hands back the one it has, if it has one.
    return await pushManager.subscribe(options);
  } catch (thrown) {
    // Made with an older key: it cannot be used, only replaced.
    const old = await pushManager.getSubscription();
    if (!old) throw thrown;
    await old.unsubscribe();
    return pushManager.subscribe(options);
  }
}

function save(subscription: PushSubscription) {
  const { keys } = subscription.toJSON();
  return saveReminderDevice({
    endpoint: subscription.endpoint,
    p256dh: keys?.p256dh ?? "",
    auth: keys?.auth ?? "",
  });
}

export async function reminderState(userId: string): Promise<ReminderState> {
  if (!supported()) {
    return /iPhone|iPad|iPod/.test(navigator.userAgent)
      ? "install"
      : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted" || owner() !== userId) return "off";
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? "on" : "off";
}

/** Asks for permission, so it has to be called straight from a tap. */
export async function turnOnReminders(
  userId: string,
  publicKey: string,
): Promise<ActionResult<undefined>> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return fail("Paisa needs permission to send notifications.");
  }
  let subscription: PushSubscription;
  try {
    subscription = await subscribe(publicKey);
  } catch (thrown) {
    console.error("[reminders]", thrown);
    return fail("This browser could not turn on reminders. Try again.");
  }
  const saved = await save(subscription);
  if (saved.ok) setOwner(userId);
  return saved;
}

export async function turnOffReminders(): Promise<ActionResult<undefined>> {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    const removed = await removeReminderDevice({
      endpoint: subscription.endpoint,
    });
    if (!removed.ok) return removed;
    // Off already, as far as anything being sent goes.
    await subscription.unsubscribe().catch(() => false);
  }
  setOwner(null);
  return ok(undefined);
}

/**
 * Says again that this browser wants them. Signing out ends reminders, and a
 * browser may change its address: opening the app puts both right for the
 * person who turned them on, and for nobody else.
 */
export async function renewReminders(userId: string, publicKey: string) {
  if (owner() !== userId || !supported()) return;
  if (Notification.permission !== "granted") return;
  const saved = await save(await subscribe(publicKey));
  if (!saved.ok) console.error("[reminders]", saved.error);
}
