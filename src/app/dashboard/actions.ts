"use server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { requireCreator } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { profileUpdateSchema, razorpaySettingsSchema, upiSettingsSchema } from "@/lib/validation";
import { encryptSecret, decryptSecret } from "@/lib/security/crypto";
import { rateLimit } from "@/lib/security/rate-limit";
import { publicEnv, serverEnv } from "@/lib/env";
import { rupeesToPaise } from "@/lib/money";
import { audit } from "@/lib/audit";
import { usernameTag } from "@/lib/data/public";
import { creatorConfirmUpi, PaymentFlowError, testRazorpayCredentials } from "@/lib/payments/service";
import { logger } from "@/lib/logger";

export type FormState = { status: "idle" | "ok" | "error"; message?: string; fieldErrors?: Record<string, string> };

function invalidate(username: string) {
  revalidateTag(usernameTag(username), "max");
  revalidateTag("explore", "max");
}

/** Only accept image URLs that point into this user's own storage folder. */
function ownMediaUrl(value: FormDataEntryValue | null, userId: string): string | null | "invalid" {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) return null;
  const prefix = `${publicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/profile-media/${userId}/`;
  if (!v.startsWith(prefix) || v.length > 500 || /[\s"'<>]/.test(v)) return "invalid";
  return v;
}

function parseRupeeList(input: string): number[] {
  return input
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => rupeesToPaise(Number(s)));
}

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireCreator();
  if (!(await rateLimit("profileUpdate", user.id))) return { status: "error", message: "rate_limited" };

  const labels = formData.getAll("linkLabel").map(String);
  const urls = formData.getAll("linkUrl").map(String);
  const links = labels
    .map((label, i) => ({ label: label.trim(), url: (urls[i] ?? "").trim() }))
    .filter((l) => l.label || l.url);

  const parsed = profileUpdateSchema.safeParse({
    display_name: formData.get("display_name"),
    bio: formData.get("bio") ?? "",
    description: formData.get("description") ?? "",
    links,
    suggested_amount_paise: rupeesToPaise(Number(formData.get("suggested_amount"))),
    preset_amounts_paise: parseRupeeList(String(formData.get("presets") ?? "")),
    thank_you_message: formData.get("thank_you_message") ?? "",
    accent: formData.get("accent"),
  });
  const avatar = ownMediaUrl(formData.get("avatar_url"), user.id);
  const cover = ownMediaUrl(formData.get("cover_url"), user.id);

  if (!parsed.success || avatar === "invalid" || cover === "invalid") {
    const fieldErrors: Record<string, string> = {};
    if (!parsed.success) for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] = issue.message;
    if (avatar === "invalid") fieldErrors.avatar_url = "invalid";
    if (cover === "invalid") fieldErrors.cover_url = "invalid";
    return { status: "error", message: "invalid", fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ ...parsed.data, avatar_url: avatar, cover_url: cover })
    .eq("id", user.id);
  if (error) {
    logger.error("profile_update_failed", { error });
    return { status: "error", message: "server" };
  }
  await audit({ actorId: user.id, action: "profile.updated" });
  invalidate(user.profile.username);
  revalidatePath("/dashboard", "layout");
  return { status: "ok" };
}

export async function saveRazorpayAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireCreator();
  if (!(await rateLimit("profileUpdate", user.id))) return { status: "error", message: "rate_limited" };
  const parsed = razorpaySettingsSchema.safeParse({
    keyId: formData.get("keyId"),
    keySecret: String(formData.get("keySecret") ?? "") || undefined,
    webhookSecret: String(formData.get("webhookSecret") ?? "") || undefined,
  });
  if (!parsed.success) return { status: "error", message: "invalid" };

  const db = createAdminClient();
  const key = serverEnv().ENCRYPTION_KEY;
  const { data: existing } = await db
    .from("payment_accounts")
    .select("razorpay_key_secret_enc, razorpay_webhook_secret_enc")
    .eq("creator_id", user.id)
    .maybeSingle<{ razorpay_key_secret_enc: string | null; razorpay_webhook_secret_enc: string | null }>();

  const keySecret =
    parsed.data.keySecret ?? (existing?.razorpay_key_secret_enc ? await decryptSecret(existing.razorpay_key_secret_enc, key) : null);
  const webhookSecretEnc = parsed.data.webhookSecret
    ? await encryptSecret(parsed.data.webhookSecret, key)
    : (existing?.razorpay_webhook_secret_enc ?? null);
  if (!keySecret || !webhookSecretEnc) return { status: "error", message: "missing_secret" };

  let valid = false;
  try {
    valid = await testRazorpayCredentials(parsed.data.keyId, keySecret);
  } catch (error) {
    logger.warn("razorpay_test_failed", { error });
    return { status: "error", message: "unreachable" };
  }
  if (!valid) return { status: "error", message: "verify_failed" };

  const { error } = await db.from("payment_accounts").upsert(
    {
      creator_id: user.id,
      razorpay_key_id: parsed.data.keyId,
      razorpay_key_secret_enc: await encryptSecret(keySecret, key),
      razorpay_webhook_secret_enc: webhookSecretEnc,
      razorpay_verified_at: new Date().toISOString(),
    },
    { onConflict: "creator_id" },
  );
  if (error) return { status: "error", message: "server" };
  await db.from("profiles").update({ payment_mode: "razorpay" }).eq("id", user.id);
  await audit({ actorId: user.id, action: "payments.razorpay_updated", metadata: { keyId: parsed.data.keyId.slice(0, 13) } });
  invalidate(user.profile.username);
  revalidatePath("/dashboard", "layout");
  return { status: "ok" };
}

export async function saveUpiAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireCreator();
  if (!(await rateLimit("profileUpdate", user.id))) return { status: "error", message: "rate_limited" };
  const parsed = upiSettingsSchema.safeParse({ vpa: formData.get("vpa"), payeeName: formData.get("payeeName") });
  if (!parsed.success) return { status: "error", message: "invalid" };

  const db = createAdminClient();
  const { error } = await db
    .from("payment_accounts")
    .upsert({ creator_id: user.id, upi_vpa: parsed.data.vpa, upi_payee_name: parsed.data.payeeName }, { onConflict: "creator_id" });
  if (error) return { status: "error", message: "server" };
  await db.from("profiles").update({ payment_mode: "upi_direct" }).eq("id", user.id);
  await audit({ actorId: user.id, action: "payments.upi_updated" });
  invalidate(user.profile.username);
  revalidatePath("/dashboard", "layout");
  return { status: "ok" };
}

const confirmSchema = z.strictObject({ id: z.string().uuid(), received: z.enum(["yes", "no"]) });

export async function confirmUpiAction(formData: FormData): Promise<void> {
  const user = await requireCreator();
  if (!(await rateLimit("profileUpdate", user.id))) return;
  const parsed = confirmSchema.safeParse({ id: formData.get("id"), received: formData.get("received") });
  if (!parsed.success) return;
  try {
    await creatorConfirmUpi(parsed.data.id, user.id, parsed.data.received === "yes");
  } catch (error) {
    if (!(error instanceof PaymentFlowError)) logger.error("confirm_upi_failed", { error });
  }
  invalidate(user.profile.username);
  revalidatePath("/dashboard", "layout");
}
