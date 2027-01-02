import {
  type Reminder,
  type ReminderMessage,
  reminderMessage,
} from "./message";

export type Device = NonNullable<Reminder["devices"]>[number];

/** Sends one message to one device. Throws with a `statusCode` when refused. */
export type Push = (
  device: Device,
  message: ReminderMessage,
  secondsLeft: number,
) => Promise<unknown>;

/**
 * What went wrong, for the log: the push service's status, or the network's
 * code. Never the address, which is all it takes to reach a phone.
 */
function reasonOf(thrown: unknown): string {
  const { statusCode, code, name } = (thrown ?? {}) as Record<string, unknown>;
  return String(statusCode ?? code ?? name ?? "unknown");
}

/** The browser took the permission back, or was uninstalled. */
const isGone = (reason: string) => reason === "404" || reason === "410";

/**
 * Sends every reminder to all of its person's devices.
 *
 * One device is enough to count as told: asking again for the sake of a
 * second would tell the first one twice.
 */
export async function deliver(reminders: Reminder[], push: Push) {
  const sent: { user_id: string; due_on: string }[] = [];
  const gone: string[] = [];
  const failed: string[] = [];

  await Promise.all(
    reminders.map(async (reminder) => {
      const message = reminderMessage(reminder);
      const reached = await Promise.all(
        (reminder.devices ?? []).map(async (device) => {
          try {
            await push(device, message, reminder.seconds_left);
            return true;
          } catch (thrown) {
            const reason = reasonOf(thrown);
            if (isGone(reason)) gone.push(device.id);
            else failed.push(reason);
            return false;
          }
        }),
      );
      if (reached.includes(true)) {
        sent.push({ user_id: reminder.user_id, due_on: reminder.due_on });
      }
    }),
  );
  return { sent, gone, failed };
}
