import "server-only";

/**
 * The pair that proves to a phone's push service that Paisa sent a message.
 * Null until docs/reminders.md has been followed: then nothing about
 * reminders is shown and nothing is sent.
 */
export function reminderKeys(): {
  publicKey: string;
  privateKey: string;
} | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}
