import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Everything except Next internals, the PWA shell files and static assets,
     * so the session is refreshed on navigations but not on every image.
     * Nor on share/receive, which only passes a share on: a sign-in
     * redirect there would carry the shared picture to the login page.
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|ocr/|share/receive|brand/|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
