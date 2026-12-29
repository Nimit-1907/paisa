import { NextResponse } from "next/server";

import { LOCKED_RESPONSE, appLocked } from "@/lib/app-lock";
import { MAX_BACKUP_BYTES, readBackup } from "@/lib/backup";
import { getSessionUser } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Restore: adds what the backup has and this account does not.
 *
 * A route rather than a Server Action because a Server Action's body stops
 * at 1 MB, and years of records are more than that. restore_backup() does
 * the work in one transaction and never overwrites or deletes.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  if (await appLocked()) {
    return NextResponse.json(LOCKED_RESPONSE.body, LOCKED_RESPONSE.init);
  }

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BACKUP_BYTES) {
    return NextResponse.json(
      { error: "That file is too big to restore." },
      { status: 413 },
    );
  }

  const text = await request.text();
  if (text.length > MAX_BACKUP_BYTES) {
    return NextResponse.json(
      { error: "That file is too big to restore." },
      { status: 413 },
    );
  }

  const read = readBackup(text);
  if (!read.ok) {
    return NextResponse.json({ error: read.error }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("restore_backup", {
    p_backup: read.backup as unknown as Json,
  });

  if (error) {
    if (error.message.includes("another currency")) {
      return NextResponse.json(
        {
          error: `That backup is in ${read.backup.currency.code}. Set Paisa to ${read.backup.currency.code} in Settings, then restore.`,
        },
        { status: 400 },
      );
    }
    console.error("[restore]", error.code, error.message);
    return NextResponse.json(
      {
        error:
          "Could not restore that backup. Nothing was changed: it is all or nothing.",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ added: data as Record<string, number> });
}
