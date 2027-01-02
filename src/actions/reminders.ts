"use server";

import {
  type ActionResult,
  failFromDb,
  ok,
  parseInput,
} from "@/lib/action-result";
import { requireUser } from "@/lib/auth-guard";
import {
  type ReminderDeviceInput,
  reminderDeviceSchema,
} from "@/lib/schemas/reminders";
import { createClient } from "@/lib/supabase/server";

/** Turns bill reminders on for this browser, for as long as it is signed in. */
export async function saveReminderDevice(
  input: ReminderDeviceInput,
): Promise<ActionResult<undefined>> {
  const parsed = parseInput(reminderDeviceSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { error } = await supabase.rpc("save_reminder_device", {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.p256dh,
    p_auth: parsed.data.auth,
  });
  if (error)
    return failFromDb(error, "Could not turn on reminders. Try again.");
  return ok(undefined);
}

/** Turns them off for this browser. One already gone is off as well. */
export async function removeReminderDevice(input: {
  endpoint: string;
}): Promise<ActionResult<undefined>> {
  const parsed = parseInput(
    reminderDeviceSchema.pick({ endpoint: true }),
    input,
  );
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { error } = await supabase
    .from("reminder_devices")
    .delete()
    .eq("user_id", user.id)
    .eq("endpoint", parsed.data.endpoint);
  if (error) {
    return failFromDb(error, "Could not turn off reminders. Try again.");
  }
  return ok(undefined);
}
