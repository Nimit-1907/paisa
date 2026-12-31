import { z } from "zod";

const message = "This browser cannot get reminders.";

/** The database holds the list of push services an address may belong to. */
export const reminderDeviceSchema = z.object({
  endpoint: z.string().url(message).max(1000, message),
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}=*$/, message),
  auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}=*$/, message),
});

export type ReminderDeviceInput = z.input<typeof reminderDeviceSchema>;
