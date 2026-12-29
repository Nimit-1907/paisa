import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

/**
 * Who is signed in, checked without asking the Auth server.
 *
 * `getUser()` is a round trip to Auth on every call, and the local Auth
 * server answers them one at a time: a page load is the document plus the
 * dock's five prefetches, each with a middleware check and a layout check,
 * and twelve of those queued for 260ms in front of an empty Records screen.
 *
 * The access token is a signed JWT, so the signature can be checked here
 * instead:
 *
 * - HS256 (the local stack, and projects on the legacy secret): verified
 *   with SUPABASE_JWT_SECRET through Web Crypto, which runs in middleware
 *   too.
 * - Asymmetric keys (new hosted projects): `getClaims()`, which verifies
 *   against the project's published JWKS and caches it.
 * - HS256 without the secret configured: `getClaims()` again, which falls
 *   back to `getUser()`. Slower, never wrong.
 *
 * A signature alone cannot know that the session was signed out on another
 * device, or that its user was deleted, so one more question goes to the
 * database: `session_is_active()`, an indexed lookup in auth.sessions.
 * PostgREST answers those in parallel, which is the whole difference from
 * Auth's /user. Revocation is immediate, as it was with getUser().
 *
 * Writes go further still: server actions call `requireUser()`, which asks
 * Auth, and every query is checked against the same token by RLS.
 */
export type VerifiedUser = { id: string; email: string | null };

type Claims = {
  sub?: unknown;
  aud?: unknown;
  iss?: unknown;
  email?: unknown;
  exp?: unknown;
  role?: unknown;
};

const encoder = new TextEncoder();
// Cached against the secret it was imported from, so a changed secret
// (rotation, a test) imports a new key rather than verifying with the old.
let hmacKey: { secret: string; key: Promise<CryptoKey> } | null = null;

function keyFor(secret: string): Promise<CryptoKey> {
  if (hmacKey?.secret !== secret) {
    hmacKey = {
      secret,
      key: crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"],
      ),
    };
  }
  return hmacKey.key;
}

function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function decodeJson(part: string): Record<string, unknown> | null {
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part)));
  } catch {
    return null;
  }
}

/** The claims of an HS256 token signed with `secret`, or null. */
export async function verifyHs256(
  token: string,
  secret: string,
  now: number = Date.now(),
): Promise<Claims | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  if (decodeJson(header)?.alg !== "HS256") return null;

  // atob throws on a malformed segment; a cookie is not trusted input, and
  // a broken one means signed out, not a 500.
  let signatureBytes: Uint8Array<ArrayBuffer>;
  try {
    signatureBytes = base64UrlToBytes(signature);
  } catch {
    return null;
  }

  const valid = await crypto.subtle.verify(
    "HMAC",
    await keyFor(secret),
    signatureBytes,
    encoder.encode(`${header}.${payload}`),
  );
  if (!valid) return null;

  const claims = decodeJson(payload) as Claims | null;
  if (!claims || typeof claims.exp !== "number") return null;
  if (claims.exp * 1000 <= now) return null;

  return claims;
}

/** Who issues this project's tokens: `<project url>/auth/v1`. */
function expectedIssuer(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url ? `${url.replace(/\/+$/, "")}/auth/v1` : null;
}

function toUser(claims: Claims | null | undefined): VerifiedUser | null {
  if (!claims || typeof claims.sub !== "string" || claims.sub === "") {
    return null;
  }
  // Another Auth server that happened to share the secret is not this one.
  const issuer = expectedIssuer();
  if (issuer && claims.iss !== issuer) return null;
  // An anon-key token is signed too, and carries no user. Auth issues a
  // signed-in user's token for the "authenticated" audience; anything else
  // signed with the same secret is not a session.
  if (claims.role !== "authenticated") return null;
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes("authenticated")) return null;

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
  };
}

type AuthClient = {
  auth: Pick<SupabaseClient["auth"], "getSession" | "getClaims">;
};
type RpcClient = { rpc: SupabaseClient<Database>["rpc"] };

/**
 * Who the session cookie says this is, its signature checked, or null.
 *
 * Not yet a signed-in user: the session may have been ended on another
 * device. Only for where {@link sessionIsActive} is asked as well.
 *
 * `getSession()` reads the cookie and refreshes an expired token (which is
 * why middleware must call this through a client that can write cookies);
 * it is never trusted on its own, the token it returns is verified below.
 */
export async function getTokenUser(
  supabase: AuthClient,
): Promise<VerifiedUser | null> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (unanswered(sessionError)) throw new SessionCheckError(sessionError);
  const token = session?.access_token;
  return token ? verifiedClaims(supabase, token) : null;
}

/**
 * Whether the session behind the token is still open.
 *
 * Throws {@link SessionCheckError} when that cannot be found out.
 */
export async function sessionIsActive(supabase: RpcClient): Promise<boolean> {
  let answer = await supabase.rpc("session_is_active");
  // One more try: most failures here are a connection dropped for a moment.
  if (answer.error && !refused(answer.status)) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    answer = await supabase.rpc("session_is_active");
  }
  if (answer.error) {
    console.error("[auth]", answer.error.message);
    // The database read the token and turned it away: that is an answer.
    if (refused(answer.status)) return false;
    throw new SessionCheckError(answer.error);
  }
  return answer.data === true;
}

/** The signed-in user: the token verified, then its session looked up. */
export async function getVerifiedUser(
  supabase: AuthClient & RpcClient,
): Promise<VerifiedUser | null> {
  const user = await getTokenUser(supabase);
  return user && (await sessionIsActive(supabase)) ? user : null;
}

/**
 * Nobody could say whether this session is still good.
 *
 * Never a yes, and not "signed out" either. Read as signed out, one failed
 * check on Home sent a signed-in person to /login, whose own check passed
 * and sent them back, and the page stayed blank between the two.
 */
export class SessionCheckError extends Error {
  constructor(cause: unknown) {
    super("Could not check the session", { cause });
    this.name = "SessionCheckError";
  }
}

const refused = (status: number | undefined) =>
  status === 401 || status === 403;

/** Auth's own name for "no answer": a dropped connection or a bad gateway. */
function unanswered(error: { name?: string } | null | undefined): boolean {
  return error?.name === "AuthRetryableFetchError";
}

async function verifiedClaims(
  supabase: { auth: Pick<SupabaseClient["auth"], "getClaims"> },
  token: string,
): Promise<VerifiedUser | null> {
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (secret && decodeJson(token.split(".")[0] ?? "")?.alg === "HS256") {
    return toUser(await verifyHs256(token, secret));
  }

  const { data, error } = await supabase.auth.getClaims(token);
  if (unanswered(error)) throw new SessionCheckError(error);
  if (error || !data) return null;
  return toUser(data.claims as Claims);
}
