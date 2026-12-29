import { type NextRequest, NextResponse } from "next/server";

import { createServerClient } from "@supabase/ssr";

import {
  HOME_PATH,
  LOGIN_PATH,
  isAppPath,
  isAuthPath,
  safeNextPath,
} from "@/lib/routes";
import type { Database } from "@/types/database";

import { supabaseEnv } from "./env";
import { SessionCheckError, getVerifiedUser } from "./verify";

/**
 * Refreshes the Supabase session on every matched request, keeps the auth
 * cookies in sync between request and response, and decides who may see what.
 *
 * Returning `supabaseResponse` (rather than a fresh NextResponse) is
 * important: a new response object drops the refreshed cookies and signs the
 * user out at random. The redirects below copy those cookies across for the
 * same reason.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const { url, anonKey } = supabaseEnv();

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Do not run code between createServerClient and getUser(): this call is
  // what refreshes the token and writes the cookies above.
  // Verified locally rather than with getUser(): see ./verify.ts. Called
  // here, through a client that can write cookies, so an expired token is
  // refreshed before the page reads it.
  //
  // A check nobody answered counts as signed out here, so nothing opens on
  // it. This cannot loop: /login checks again, and a page that cannot tell
  // shows the error screen rather than sending anyone back.
  const user = await getVerifiedUser(supabase).catch((thrown: unknown) => {
    if (thrown instanceof SessionCheckError) return null;
    throw thrown;
  });

  const { pathname, search } = request.nextUrl;

  if (!user && isAppPath(pathname)) {
    const target = request.nextUrl.clone();
    target.pathname = LOGIN_PATH;
    target.search = "";
    // Remember where they were headed, so signing in finishes the journey.
    target.searchParams.set("next", `${pathname}${search}`);
    return redirectKeepingCookies(target, supabaseResponse);
  }

  // The landing page is a pitch, and someone signed in has already been
  // pitched. The other public pages stay readable either way.
  if (user && pathname === "/") {
    const target = request.nextUrl.clone();
    target.pathname = HOME_PATH;
    target.search = "";
    return redirectKeepingCookies(target, supabaseResponse);
  }

  if (user && isAuthPath(pathname)) {
    const target = request.nextUrl.clone();
    target.pathname = safeNextPath(request.nextUrl.searchParams.get("next"));
    target.search = "";
    return redirectKeepingCookies(target, supabaseResponse);
  }

  return supabaseResponse;
}

/**
 * A redirect built from scratch would throw away the Set-Cookie headers the
 * refresh just produced, so the next request would arrive unauthenticated and
 * bounce again, the classic redirect loop.
 */
function redirectKeepingCookies(target: URL, carrying: NextResponse) {
  const response = NextResponse.redirect(target);

  for (const cookie of carrying.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  return response;
}
