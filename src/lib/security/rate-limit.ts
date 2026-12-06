import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";

export const RATE_LIMITS = {
  login: { limit: 10, windowSeconds: 900 },
  loginEmail: { limit: 5, windowSeconds: 900 },
  signup: { limit: 5, windowSeconds: 3600 },
  passwordReset: { limit: 5, windowSeconds: 3600 },
  createContribution: { limit: 12, windowSeconds: 60 },
  verifyContribution: { limit: 30, windowSeconds: 60 },
  claimUpi: { limit: 10, windowSeconds: 600 },
  report: { limit: 5, windowSeconds: 3600 },
  translate: { limit: 20, windowSeconds: 60 },
  export: { limit: 10, windowSeconds: 300 },
  statusPoll: { limit: 60, windowSeconds: 60 },
  profileUpdate: { limit: 30, windowSeconds: 600 },
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;

/**
 * Database-backed fixed-window limiter, shared by every stateless instance.
 * Fails OPEN on database errors (logged) so an outage does not lock users
 * out; Supabase Auth and the gateway apply their own limits as well.
 */
// Staging-only knob for load tests (e.g. 1000). Never set this in production.
const MULTIPLIER = Math.max(1, Number(process.env.RATE_LIMIT_MULTIPLIER) || 1);

export async function rateLimit(name: RateLimitName, identifier: string): Promise<boolean> {
  const { windowSeconds } = RATE_LIMITS[name];
  const limit = RATE_LIMITS[name].limit * MULTIPLIER;
  try {
    const { data, error } = await createAdminClient().rpc("check_rate_limit", {
      p_key: `${name}:${identifier}`,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) throw error;
    return data === true;
  } catch (error) {
    logger.warn("rate_limit_unavailable", { name, error });
    return true;
  }
}
