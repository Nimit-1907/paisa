import { NextResponse } from "next/server";

import { LOCKED_RESPONSE, appLocked } from "@/lib/app-lock";
import { getSessionUser } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Everything the user owns, as one JSON file: the Backup download.
 *
 * Built by backup_data() in the database, so what is written is exactly
 * what restore_backup() reads back. The session is checked first so an
 * expired cookie is a 401, not an empty backup that looks like no data.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  if (await appLocked()) {
    return NextResponse.json(LOCKED_RESPONSE.body, LOCKED_RESPONSE.init);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("backup_data");
  if (error) {
    console.error("[backup]", error.message);
    return NextResponse.json(
      { error: "Could not build the backup." },
      { status: 500 },
    );
  }

  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="paisa-backup-${day}.json"`,
      "cache-control": "no-store",
    },
  });
}
