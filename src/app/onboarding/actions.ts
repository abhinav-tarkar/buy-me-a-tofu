"use server";
import { redirect } from "next/navigation";
import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { displayNameSchema, usernameSchema } from "@/lib/validation";
import { rateLimit } from "@/lib/security/rate-limit";
import { audit } from "@/lib/audit";

export type OnboardingState = { status: "idle" | "error"; error?: "taken" | "invalid"; username?: string };

export async function becomeCreatorAction(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const user = await requireUser("/onboarding");
  const raw = String(formData.get("username") ?? "");
  const username = usernameSchema.safeParse(raw);
  const displayName = displayNameSchema.safeParse(String(formData.get("displayName") ?? ""));
  if (!username.success || !displayName.success) return { status: "error", error: "invalid", username: raw.slice(0, 60) };
  if (!(await rateLimit("onboarding", user.id))) return { status: "error", error: "invalid", username: username.data };

  const supabase = await createClient();
  const { error } = await supabase.rpc("become_creator", { p_username: username.data, p_display_name: displayName.data });
  if (error) {
    return { status: "error", error: error.code === "23505" ? "taken" : "invalid", username: raw };
  }
  await audit({ actorId: user.id, action: "creator.onboarded", targetType: "username", targetId: username.data });
  revalidateTag("explore", "max");
  redirect("/dashboard/payments?welcome=1");
}
