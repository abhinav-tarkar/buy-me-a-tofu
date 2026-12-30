import { unstable_cache } from "next/cache";
import { translateSchema } from "@/lib/validation";
import { errorJson, json, PayloadTooLargeError, readJson, rejectCrossOrigin, requestIpHash } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { serverEnv } from "@/lib/env";
import { sha256Hex } from "@/lib/security/crypto";
import { logger } from "@/lib/logger";

/**
 * Optional, on-demand translation of user-generated text (bios, messages)
 * via a self-hosted or public LibreTranslate instance (open source).
 * Results are cached, so the same text is translated at most once a day.
 * Original content is never overwritten.
 */
async function translate(text: string, target: string): Promise<string> {
  const env = serverEnv();
  if (!env.LIBRETRANSLATE_URL) throw new Error("not_configured");
  const res = await fetch(`${env.LIBRETRANSLATE_URL.replace(/\/$/, "")}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q: text, source: "auto", target, format: "text", api_key: env.LIBRETRANSLATE_API_KEY }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`translate_${res.status}`);
  const data = (await res.json()) as { translatedText?: string };
  if (typeof data.translatedText !== "string") throw new Error("translate_bad_response");
  return data.translatedText.slice(0, 4000);
}

export async function POST(request: Request) {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  if (!process.env.LIBRETRANSLATE_URL) return errorJson("not_configured", 501);
  const { ipHash } = await requestIpHash(request);
  if (!(await rateLimit("translate", ipHash))) return errorJson("rate_limited", 429);

  let body: unknown;
  try {
    body = await readJson(request, 8192);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return errorJson("payload_too_large", 413);
    return errorJson("invalid_json", 400);
  }
  const parsed = translateSchema.safeParse(body);
  if (!parsed.success) return errorJson("invalid_input", 422);
  const { text, target } = parsed.data;

  try {
    const key = await sha256Hex(`${target}:${text}`);
    const translated = await unstable_cache(() => translate(text, target), ["translate", key], { revalidate: 86_400 })();
    return json({ translatedText: translated });
  } catch (error) {
    logger.warn("translate_failed", { error });
    return errorJson("translate_failed", 502);
  }
}
