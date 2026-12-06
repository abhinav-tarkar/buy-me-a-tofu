import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";
import { getClientIp, hashIp } from "@/lib/security/request";
import { logger } from "@/lib/logger";

export type AuditAction =
  | "auth.login"
  | "auth.login_failed"
  | "auth.signup"
  | "auth.password_reset_requested"
  | "auth.password_changed"
  | "creator.onboarded"
  | "profile.updated"
  | "payments.razorpay_updated"
  | "payments.upi_updated"
  | "payments.mode_changed"
  | "contribution.creator_confirmed"
  | "contribution.creator_rejected"
  | "contribution.signature_mismatch"
  | "webhook.signature_invalid"
  | "admin.user_suspended"
  | "admin.user_unsuspended"
  | "admin.report_resolved"
  | "admin.report_dismissed"
  | "report.created";

export async function currentIpHash(): Promise<string | null> {
  try {
    const h = await headers();
    return await hashIp(getClientIp(h), serverEnv().IP_HASH_SALT);
  } catch {
    return null;
  }
}

/** Append an audit entry. Never throws: audit failures are logged instead. */
export async function audit(entry: {
  actorId: string | null;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipHash?: string | null;
}) {
  try {
    const { error } = await createAdminClient()
      .from("audit_logs")
      .insert({
        actor_id: entry.actorId,
        action: entry.action,
        target_type: entry.targetType ?? null,
        target_id: entry.targetId ?? null,
        metadata: entry.metadata ?? {},
        ip_hash: entry.ipHash === undefined ? await currentIpHash() : entry.ipHash,
      });
    if (error) throw error;
  } catch (error) {
    logger.error("audit_write_failed", { action: entry.action, error });
  }
}
