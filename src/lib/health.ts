import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function pingDatabase(): Promise<{ ok: boolean; latencyMs: number }> {
  const started = performance.now();
  try {
    const { error } = await createAdminClient().from("profiles").select("id", { head: true, count: "estimated" }).limit(1);
    return { ok: !error, latencyMs: Math.round(performance.now() - started) };
  } catch {
    return { ok: false, latencyMs: Math.round(performance.now() - started) };
  }
}
