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
  onboarding: { limit: 10, windowSeconds: 3600 },
  adminAction: { limit: 60, windowSeconds: 60 },
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;

/**
 * Database-backed fixed-window limiter, shared by every stateless instance.
 * On database errors (logged) it falls back to a per-instance counter with the
 * same limits, so an outage neither locks users out nor removes the limit.
 */
const MAX_MEMORY_KEYS = 10_000;
const memory = new Map<string, { count: number; resetAt: number }>();

/** Fixed-window counter for one server process. Exported for tests. */
export function memoryRateLimit(key: string, limit: number, windowSeconds: number, now = Date.now()): boolean {
  const entry = memory.get(key);
  if (entry && entry.resetAt > now) {
    entry.count += 1;
    return entry.count <= limit;
  }
  if (memory.size >= MAX_MEMORY_KEYS) {
    for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
    // Still full: drop the oldest entry, so memory stays bounded under attack.
    if (memory.size >= MAX_MEMORY_KEYS) memory.delete(memory.keys().next().value!);
  }
  memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
  return limit >= 1;
}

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
    return memoryRateLimit(`${name}:${identifier}`, limit, windowSeconds);
  }
}
