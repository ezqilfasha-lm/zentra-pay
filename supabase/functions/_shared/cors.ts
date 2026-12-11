// Centralized CORS for all edge functions.
//
// Set the ALLOWED_ORIGINS secret to a comma-separated allowlist of trusted
// origins, e.g. "https://app.zentrapay.com,https://zentra-pay.vercel.app".
// When an incoming Origin is on the list it is echoed back; otherwise the first
// allowlisted origin is returned (so untrusted sites are not granted access).
// If ALLOWED_ORIGINS is unset we fall back to "*" to preserve the previous
// behaviour for local development — set the secret in production.

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version";

/** Per-request CORS headers with an origin allowlist. */
export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allowOrigin =
    ALLOWED_ORIGINS.length === 0
      ? "*"
      : ALLOWED_ORIGINS.includes(origin)
        ? origin
        : ALLOWED_ORIGINS[0];

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": ALLOW_HEADERS,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
