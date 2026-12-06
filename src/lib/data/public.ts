import "server-only";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { PUBLIC_PROFILE_COLUMNS, type Profile } from "@/lib/types";

export const creatorTag = (id: string) => `creator:${id}`;
export const usernameTag = (username: string) => `username:${username.toLowerCase()}`;

/**
 * Public data is read with the service client but restricted to public
 * columns and public rows, then cached (60s + on-demand tag revalidation),
 * so a popular creator page costs ~1 DB query per minute, not per visit.
 */
export function getPublicProfile(username: string): Promise<Profile | null> {
  const normalized = username.toLowerCase();
  return unstable_cache(
    async () => {
      const { data, error } = await createAdminClient()
        .from("profiles")
        .select(PUBLIC_PROFILE_COLUMNS)
        .eq("username", normalized)
        .in("role", ["creator", "admin"])
        .eq("is_suspended", false)
        .maybeSingle<Profile>();
      if (error) throw error;
      return data;
    },
    ["public-profile", normalized],
    { revalidate: 60, tags: [usernameTag(normalized)] },
  )();
}

export interface PublicSupporter {
  name: string | null;
  message: string;
  createdAt: string;
}

export function getRecentSupporters(creatorId: string, limit = 10): Promise<PublicSupporter[]> {
  return unstable_cache(
    async () => {
      const { data, error } = await createAdminClient()
        .from("contributions")
        .select("supporter_name, is_anonymous, message, paid_at")
        .eq("creator_id", creatorId)
        .eq("status", "successful")
        .order("paid_at", { ascending: false })
        .limit(limit)
        .returns<{ supporter_name: string; is_anonymous: boolean; message: string; paid_at: string }[]>();
      if (error) throw error;
      // Anonymous supporters: never expose a name.
      return (data ?? []).map((c) => ({
        name: c.is_anonymous || !c.supporter_name ? null : c.supporter_name,
        message: c.message,
        createdAt: c.paid_at,
      }));
    },
    ["recent-supporters", creatorId, String(limit)],
    { revalidate: 60, tags: [creatorTag(creatorId)] },
  )();
}

export interface ExploreResult {
  creators: Pick<Profile, "id" | "username" | "display_name" | "bio" | "avatar_url" | "supporter_count" | "accent">[];
  total: number;
}

export const EXPLORE_PAGE_SIZE = 24;

export function sanitizeSearch(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[^\p{L}\p{M}\p{N} _-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

export function exploreCreators(query: string, page: number): Promise<ExploreResult> {
  const q = sanitizeSearch(query);
  return unstable_cache(
    async () => {
      let req = createAdminClient()
        .from("profiles")
        .select("id, username, display_name, bio, avatar_url, supporter_count, accent", { count: "estimated" })
        .eq("role", "creator")
        .eq("is_suspended", false)
        .not("username", "is", null);
      if (q) {
        // Search terms are reduced to letters, digits, spaces, "-" and "_",
        // so they can never inject PostgREST filter syntax.
        const pattern = `"*${q}*"`;
        req = req.or(`username.ilike.${pattern},display_name.ilike.${pattern}`);
      }
      const from = (page - 1) * EXPLORE_PAGE_SIZE;
      const { data, count, error } = await req
        .order("supporter_count", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, from + EXPLORE_PAGE_SIZE - 1);
      if (error) throw error;
      return { creators: (data ?? []) as ExploreResult["creators"], total: count ?? 0 };
    },
    ["explore", q.toLowerCase(), String(page)],
    { revalidate: 60, tags: ["explore"] },
  )();
}

export function getPublicReceipt(reference: string) {
  return createAdminClient()
    .from("contributions")
    .select("reference, amount_paise, currency, status, mode, verification, provider_payment_id, supporter_claimed_at, created_at, paid_at, refunded_at, creator:profiles!contributions_creator_id_fkey(username, display_name, thank_you_message)")
    .eq("reference", reference)
    .maybeSingle<{
      reference: string;
      amount_paise: number;
      currency: string;
      status: "pending" | "successful" | "failed" | "refunded";
      mode: "razorpay" | "upi_direct";
      verification: string | null;
      provider_payment_id: string | null;
      supporter_claimed_at: string | null;
      created_at: string;
      paid_at: string | null;
      refunded_at: string | null;
      creator: { username: string; display_name: string; thank_you_message: string } | null;
    }>();
}
