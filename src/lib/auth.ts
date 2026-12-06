import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { PUBLIC_PROFILE_COLUMNS, type Profile } from "@/lib/types";

export interface SessionUser {
  id: string;
  email: string | null;
  profile: Profile | null;
}

/**
 * Returns the signed-in user (JWT verified by getClaims) and their profile,
 * or null. Memoised per request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub) return null;
    const { data: profile } = await supabase
      .from("profiles")
      .select(`${PUBLIC_PROFILE_COLUMNS}, suspended_reason`)
      .eq("id", claims.sub)
      .maybeSingle<Profile>();
    return { id: claims.sub, email: (claims.email as string | undefined) ?? null, profile: profile ?? null };
  } catch {
    return null;
  }
});

export async function requireUser(next = "/dashboard"): Promise<SessionUser & { profile: Profile }> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!user.profile) redirect("/login?error=profile");
  if (user.profile.is_suspended) redirect("/suspended");
  return user as SessionUser & { profile: Profile };
}

export async function requireCreator(): Promise<SessionUser & { profile: Profile & { username: string } }> {
  const user = await requireUser();
  if (!user.profile.username || (user.profile.role !== "creator" && user.profile.role !== "admin")) {
    redirect("/onboarding");
  }
  return user as SessionUser & { profile: Profile & { username: string } };
}

export async function requireAdmin(): Promise<SessionUser & { profile: Profile }> {
  const user = await requireUser("/admin");
  if (user.profile.role !== "admin") redirect("/dashboard?error=forbidden");
  return user;
}

/** Non-redirecting variants for route handlers and server actions. */
export async function getActiveUser(): Promise<(SessionUser & { profile: Profile }) | null> {
  const user = await getSessionUser();
  if (!user?.profile || user.profile.is_suspended) return null;
  return user as SessionUser & { profile: Profile };
}
