import "server-only";
import { NextResponse } from "next/server";
import { serverEnv, siteUrl } from "@/lib/env";
import { getClientIp, hashIp, isSameOrigin } from "@/lib/security/request";

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) },
  });
}

export function errorJson(code: string, status: number) {
  return json({ error: code }, { status });
}

export function rejectCrossOrigin(request: Request): NextResponse | null {
  return isSameOrigin(request.headers, siteUrl()) ? null : errorJson("forbidden_origin", 403);
}

export async function requestIpHash(request: Request): Promise<{ ip: string; ipHash: string }> {
  const ip = getClientIp(request.headers);
  return { ip, ipHash: await hashIp(ip, serverEnv().IP_HASH_SALT) };
}

/** Parse a JSON body with a hard size cap (defence against huge payloads). */
export async function readJson(request: Request, maxBytes = 16_384): Promise<unknown> {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new Error("payload_too_large");
  const text = await request.text();
  if (text.length > maxBytes) throw new Error("payload_too_large");
  return JSON.parse(text);
}
