import { NextResponse } from "next/server";

import { createClient } from "@supabase/supabase-js";

import { readSmsBody } from "@/lib/sms-body";
import { looksLikePayment, parseSms } from "@/lib/sms-parse";
import { supabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A bank SMS is a few hundred characters; anything far larger is not one. */
const MAX_BYTES = 8 * 1024;

/**
 * Where the phone posts each bank SMS: the user's private link.
 *
 * No session: the token in the path is the key, and receive_sms() is the
 * only thing it opens, which can add a message to that user's review list
 * and nothing more. Codes, adverts and anything else that is not money
 * moving are answered politely and dropped, so a forwarding rule that
 * catches too much costs nothing.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  if (!/^[0-9a-f]{40}$/.test(token)) {
    return NextResponse.json(
      { error: "This link does not work." },
      { status: 404 },
    );
  }

  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BYTES) {
    return NextResponse.json(
      { error: "Too long for a text message." },
      { status: 413 },
    );
  }
  // rubric:allow PERF-UNBOUNDED a body with no length is read whole; live on main already, owner agreed: fixed separately
  const raw = (await request.text()).slice(0, MAX_BYTES);
  const body = readSmsBody(raw, request.headers.get("content-type"));
  if (!body) {
    return NextResponse.json(
      { error: "Send the message text." },
      { status: 400 },
    );
  }

  if (!looksLikePayment(body.text)) {
    return NextResponse.json({ ok: true, status: "ignored" });
  }

  const parsed = parseSms(body.text);
  const { url, anonKey } = supabaseEnv();
  const supabase = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("receive_sms", {
    p_token: token,
    p_body: body.text.slice(0, 1000),
    ...(body.sender ? { p_sender: body.sender } : {}),
    ...(parsed.amount ? { p_amount: parsed.amount } : {}),
    ...(parsed.direction ? { p_direction: parsed.direction } : {}),
    ...(parsed.payee ? { p_payee: parsed.payee } : {}),
    ...(parsed.last4 ? { p_last4: parsed.last4 } : {}),
    ...(parsed.day ? { p_day: parsed.day } : {}),
    ...(parsed.ref ? { p_ref: parsed.ref } : {}),
  });

  if (error) {
    console.error("[sms]", error.message);
    return NextResponse.json(
      { error: "Could not take the message. Try again." },
      { status: 500 },
    );
  }
  if (data === "unknown_link") {
    return NextResponse.json(
      { error: "This link does not work." },
      { status: 404 },
    );
  }
  if (data === "limit") {
    return NextResponse.json(
      { error: "Too many messages today." },
      { status: 429 },
    );
  }
  return NextResponse.json({ ok: true, status: data });
}

/** Opened in a browser: say what the link is for, and nothing about whose. */
export function GET() {
  return new NextResponse(
    "This is a Paisa SMS link. Your phone posts bank messages here; there is nothing to see.",
    { headers: { "content-type": "text/plain; charset=utf-8" } },
  );
}
