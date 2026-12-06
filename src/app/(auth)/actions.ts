"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { emailSchema, passwordSchema } from "@/lib/validation";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp, hashIp } from "@/lib/security/request";
import { sha256Hex } from "@/lib/security/crypto";
import { serverEnv, siteUrl, googleAuthEnabled } from "@/lib/env";
import { safeRedirectPath } from "@/lib/utils";
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";

export type AuthState = {
  status: "idle" | "error" | "ok";
  error?: "invalidCredentials" | "tooManyAttempts" | "genericError" | "weakPassword" | "emailInvalid";
  email?: string;
};

async function ipHash() {
  return hashIp(getClientIp(await headers()), serverEnv().IP_HASH_SALT);
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const password = z_string(formData.get("password"));
  const next = safeRedirectPath(String(formData.get("next") ?? ""), "/dashboard");
  if (!email.success) return { status: "error", error: "emailInvalid" };
  if (!password) return { status: "error", error: "invalidCredentials", email: email.data };

  // Brute-force protection: per IP and per account, independent of Supabase's own limits.
  const ip = await ipHash();
  const emailKey = (await sha256Hex(email.data)).slice(0, 32);
  const [ipOk, emailOk] = await Promise.all([rateLimit("login", ip), rateLimit("loginEmail", emailKey)]);
  if (!ipOk || !emailOk) return { status: "error", error: "tooManyAttempts", email: email.data };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.data, password });
  if (error || !data.user) {
    await audit({ actorId: null, action: "auth.login_failed", metadata: { emailHash: emailKey }, ipHash: ip });
    // Same message for unknown email, wrong password and unverified email (no account enumeration).
    return { status: "error", error: error?.status === 429 ? "tooManyAttempts" : "invalidCredentials", email: email.data };
  }
  await audit({ actorId: data.user.id, action: "auth.login", ipHash: ip });
  redirect(next);
}

function z_string(v: FormDataEntryValue | null): string | null {
  return typeof v === "string" && v.length > 0 && v.length <= 200 ? v : null;
}

export async function signupAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const password = passwordSchema.safeParse(formData.get("password"));
  const displayName = String(formData.get("displayName") ?? "").trim().slice(0, 60);
  if (!email.success) return { status: "error", error: "emailInvalid" };
  if (!password.success) return { status: "error", error: "weakPassword", email: email.data };

  const ip = await ipHash();
  if (!(await rateLimit("signup", ip))) return { status: "error", error: "tooManyAttempts", email: email.data };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: email.data,
    password: password.data,
    options: {
      emailRedirectTo: `${siteUrl()}/auth/callback?next=/onboarding`,
      data: { display_name: displayName },
    },
  });
  if (error) {
    logger.warn("signup_failed", { status: error.status, code: error.code });
    if (error.code === "weak_password") return { status: "error", error: "weakPassword", email: email.data };
    if (error.status === 429) return { status: "error", error: "tooManyAttempts", email: email.data };
    return { status: "error", error: "genericError", email: email.data };
  }
  if (data.user) await audit({ actorId: null, action: "auth.signup", targetType: "user", targetId: data.user.id, ipHash: ip });
  // Shown whether or not the email already exists (prevents enumeration).
  return { status: "ok", email: email.data };
}

export async function forgotPasswordAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { status: "error", error: "emailInvalid" };
  const ip = await ipHash();
  if (!(await rateLimit("passwordReset", ip))) return { status: "error", error: "tooManyAttempts" };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
  });
  if (error) logger.warn("password_reset_request_failed", { status: error.status });
  await audit({ actorId: null, action: "auth.password_reset_requested", ipHash: ip });
  return { status: "ok" };
}

export async function resetPasswordAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { status: "error", error: "weakPassword" };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { status: "error", error: "genericError" };
  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) return { status: "error", error: error.code === "weak_password" || error.code === "same_password" ? "weakPassword" : "genericError" };
  await audit({ actorId: claims.claims.sub, action: "auth.password_changed" });
  return { status: "ok" };
}

export async function googleSignInAction(formData: FormData) {
  if (!googleAuthEnabled()) redirect("/login");
  const next = safeRedirectPath(String(formData.get("next") ?? ""), "/dashboard");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/login?error=oauth");
  redirect(data.url);
}
