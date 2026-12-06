"use server";
import { headers } from "next/headers";
import { reportSchema } from "@/lib/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp, hashIp } from "@/lib/security/request";
import { serverEnv } from "@/lib/env";
import { getActiveUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

export type ReportState = { status: "idle" | "ok" | "error" | "rate_limited" };

export async function reportCreatorAction(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const parsed = reportSchema.safeParse({
    username: formData.get("username"),
    reason: formData.get("reason"),
    details: formData.get("details") ?? "",
  });
  if (!parsed.success) return { status: "error" };

  const ipHash = await hashIp(getClientIp(await headers()), serverEnv().IP_HASH_SALT);
  if (!(await rateLimit("report", ipHash))) return { status: "rate_limited" };

  const db = createAdminClient();
  const { data: creator } = await db
    .from("profiles")
    .select("id")
    .eq("username", parsed.data.username)
    .maybeSingle<{ id: string }>();
  if (!creator) return { status: "error" };

  const user = await getActiveUser();
  const { error } = await db.from("abuse_reports").insert({
    creator_id: creator.id,
    reporter_user_id: user?.id ?? null,
    reason: parsed.data.reason,
    details: parsed.data.details,
    ip_hash: ipHash,
  });
  if (error) return { status: "error" };
  await audit({ actorId: user?.id ?? null, action: "report.created", targetType: "creator", targetId: creator.id, ipHash });
  return { status: "ok" };
}
