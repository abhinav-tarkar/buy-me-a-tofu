import { NextResponse } from "next/server";
import { pingDatabase } from "@/lib/health";

/** Liveness + database readiness for uptime monitors and load balancers. */
export async function GET() {
  const db = await pingDatabase();
  const body = { status: db.ok ? "ok" : "degraded", database: db.ok ? "ok" : "error", latencyMs: db.latencyMs, time: new Date().toISOString() };
  return NextResponse.json(body, { status: db.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
