"use server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { usernameTag } from "@/lib/data/public";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/security/rate-limit";
import { resolveReportSchema, suspendSchema } from "@/lib/validation";

export async function setSuspensionAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (!(await rateLimit("adminAction", admin.id))) return;
  const parsed = suspendSchema.safeParse({
    userId: formData.get("userId"),
    suspend: formData.get("suspend"),
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success || parsed.data.userId === admin.id) return; // admins can't suspend themselves
  const suspend = parsed.data.suspend === "true";
  const db = createAdminClient();
  const { data } = await db
    .from("profiles")
    .update({ is_suspended: suspend, suspended_reason: suspend ? parsed.data.reason || null : null })
    .eq("id", parsed.data.userId)
    .neq("role", "admin")
    .select("username")
    .maybeSingle<{ username: string | null }>();
  if (!data) return;
  // Ban/unban in Supabase Auth: a banned user can't sign in or refresh their
  // session. Existing access tokens expire within the JWT lifetime, and every
  // page/action already rejects suspended profiles immediately.
  const { error: banError } = await db.auth.admin
    .updateUserById(parsed.data.userId, { ban_duration: suspend ? "876000h" : "none" })
    .catch((error: unknown) => ({ error }));
  if (banError) logger.error("admin_ban_update_failed", { targetId: parsed.data.userId, suspend, error: banError });
  await audit({
    actorId: admin.id,
    action: suspend ? "admin.user_suspended" : "admin.user_unsuspended",
    targetType: "user",
    targetId: parsed.data.userId,
    metadata: { reason: parsed.data.reason, signInUpdated: !banError },
  });
  if (data.username) revalidateTag(usernameTag(data.username), { expire: 0 });
  revalidateTag("explore", { expire: 0 });
  revalidatePath("/admin/users");
}

export async function resolveReportAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (!(await rateLimit("adminAction", admin.id))) return;
  const parsed = resolveReportSchema.safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!parsed.success) return;
  const { data: updated, error } = await createAdminClient()
    .from("abuse_reports")
    .update({ status: parsed.data.status, resolved_by: admin.id, resolved_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .eq("status", "open")
    .select("id")
    .maybeSingle<{ id: string }>();
  if (error) logger.error("admin_report_update_failed", { reportId: parsed.data.id, error });
  if (!updated) return; // unknown or already handled: nothing changed, so nothing to audit
  await audit({
    actorId: admin.id,
    action: parsed.data.status === "resolved" ? "admin.report_resolved" : "admin.report_dismissed",
    targetType: "report",
    targetId: parsed.data.id,
  });
  revalidatePath("/admin/reports");
}
