import { sha256Hex } from "./crypto";

/**
 * Best-effort client IP. Trust order: Cloudflare's header, then the first
 * X-Forwarded-For hop set by the platform proxy. Only used for rate limiting
 * and abuse signals, always stored hashed.
 */
export function getClientIp(headers: Headers): string {
  const cf = headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const real = headers.get("x-real-ip");
  if (real) return real.trim();
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return "unknown";
}

export async function hashIp(ip: string, salt: string): Promise<string> {
  return (await sha256Hex(`${salt}:${ip}`)).slice(0, 32);
}

/**
 * CSRF defence for JSON route handlers that use cookie auth. Server Actions
 * already perform an Origin check; route handlers must do it themselves.
 */
export function isSameOrigin(headers: Headers, siteUrl: string): boolean {
  const origin = headers.get("origin");
  if (!origin) {
    // Browsers always send Origin on cross-site POST; a missing Origin on a
    // state-changing request is only accepted when Sec-Fetch-Site says same-origin.
    return headers.get("sec-fetch-site") === "same-origin";
  }
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(siteUrl).origin);
  } catch {
    /* ignore */
  }
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (host) {
    allowed.add(`https://${host}`);
    if (process.env.NODE_ENV !== "production") allowed.add(`http://${host}`);
  }
  return allowed.has(origin);
}
