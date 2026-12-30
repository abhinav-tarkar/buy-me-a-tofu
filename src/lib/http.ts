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
  return JSON.parse(await readTextLimited(request, maxBytes));
}

export class PayloadTooLargeError extends Error {
  constructor() {
    super("payload_too_large");
  }
}

/** Reads a body as UTF-8 and stops at the limit, so an oversized or endless upload is never held in memory. */
export async function readTextLimited(request: Request, maxBytes: number): Promise<string> {
  if (Number(request.headers.get("content-length") ?? "0") > maxBytes) throw new PayloadTooLargeError();
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new PayloadTooLargeError();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
