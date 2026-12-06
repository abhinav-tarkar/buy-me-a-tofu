"use server";
import { redirect } from "next/navigation";
import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { usernameSchema } from "@/lib/validation";
import { audit } from "@/lib/audit";

export type OnboardingState = { status: "idle" | "error"; error?: "taken" | "invalid"; username?: string };

export async function becomeCreatorAction(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const user = await requireUser("/onboarding");
  const raw = String(formData.get("username") ?? "");
  const displayName = String(formData.get("displayName") ?? "").trim().slice(0, 60);
  const username = usernameSchema.safeParse(raw);
  if (!username.success) return { status: "error", error: "invalid", username: raw };

  const supabase = await createClient();
  const { error } = await supabase.rpc("become_creator", { p_username: username.data, p_display_name: displayName });
  if (error) {
    return { status: "error", error: error.code === "23505" ? "taken" : "invalid", username: raw };
  }
  await audit({ actorId: user.id, action: "creator.onboarded", targetType: "username", targetId: username.data });
  revalidateTag("explore", "max");
  redirect("/dashboard/payments?welcome=1");
}
