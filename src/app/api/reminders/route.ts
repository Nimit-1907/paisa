import { NextResponse } from "next/server";

import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "web-push";
import { z } from "zod";

import { deliver } from "@/lib/reminders/deliver";
import { reminderKeys } from "@/lib/reminders/keys";
import { reminderSchema } from "@/lib/reminders/message";
import { siteOrigin } from "@/lib/site";
import { supabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Whom a push service can look up. It takes an https address, nothing less. */
function contact(): string {
  const origin = siteOrigin();
  return origin.startsWith("https://") ? origin : "https://localhost";
}

/**
 * Where the database's clock says there are reminders to send.
 *
 * It shows a secret only the database knows, which is passed straight back
 * with each question: the database checks it, so nothing here holds a key
 * that could read anybody's records.
 */
export async function POST(request: Request) {
  const secret = /^Bearer ([0-9a-f]{64})$/.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  if (!secret) return NextResponse.json({ error: "No." }, { status: 401 });

  // Before anything is taken, or a day would be marked as being sent.
  const keys = reminderKeys();
  if (!keys) {
    console.error("[reminders] no VAPID keys");
    return NextResponse.json({ error: "Not set up." }, { status: 503 });
  }

  const { url, anonKey } = supabaseEnv();
  const supabase = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("take_reminders", {
    p_secret: secret,
  });
  if (error) {
    console.error("[reminders] take:", error.message);
    const status = error.code === "42501" ? 401 : 500;
    return NextResponse.json({ error: "No." }, { status });
  }

  const reminders = z.array(reminderSchema).parse(data);
  const { sent, gone, failed } = await deliver(
    reminders,
    (device, message, secondsLeft) =>
      sendNotification(
        {
          endpoint: device.endpoint,
          keys: { p256dh: device.p256dh, auth: device.auth },
        },
        JSON.stringify(message),
        {
          // Not delivered after midnight, when "tomorrow" is today.
          TTL: secondsLeft,
          urgency: "high",
          timeout: 10_000,
          vapidDetails: { subject: contact(), ...keys },
        },
      ),
  );
  if (failed.length > 0) {
    console.error("[reminders] not delivered:", failed.join(", "));
  }

  // Asked twice: one that is not marked as sent would be sent again.
  const settle = () =>
    supabase.rpc("settle_reminders", {
      p_secret: secret,
      p_sent: sent,
      p_gone: gone,
    });
  let settled = await settle();
  if (settled.error) settled = await settle();
  if (settled.error) {
    console.error("[reminders] settle:", settled.error.message);
    return NextResponse.json({ error: "Not marked." }, { status: 500 });
  }

  return NextResponse.json({
    sent: sent.length,
    gone: gone.length,
    failed: failed.length,
  });
}
