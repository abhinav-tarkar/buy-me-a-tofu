import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

let cached: SupabaseClient | undefined;

/**
 * Service-role client that BYPASSES Row Level Security. Only use it in server
 * code after performing explicit authorization checks. Never import this from
 * a Client Component (the `server-only` import enforces that at build time).
 */
export function createAdminClient(): SupabaseClient {
  if (cached) return cached;
  cached = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-application-name": "buy-me-a-tofu" } },
  });
  return cached;
}
