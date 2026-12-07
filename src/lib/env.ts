import { z } from "zod";

/**
 * Environment access. Validation is lazy so that `next build` works without
 * secrets; a clear error is thrown the first time a missing variable is used
 * at runtime.
 */

const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_GOOGLE_AUTH_ENABLED: z.enum(["true", "false"]).default("false"),
  NEXT_PUBLIC_GITHUB_URL: z.string().url().default("https://github.com/abhinav-tarkar/buy-me-a-tofu"),
  NEXT_PUBLIC_CONTACT_EMAIL: z.string().email().default("hello@example.com"),
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  /** base64-encoded 32 random bytes; `openssl rand -base64 32` */
  ENCRYPTION_KEY: z
    .string()
    .refine((v) => {
      try {
        return Buffer.from(v, "base64").length === 32;
      } catch {
        return false;
      }
    }, "ENCRYPTION_KEY must be base64 encoding of exactly 32 bytes"),
  IP_HASH_SALT: z.string().min(16),
  LIBRETRANSLATE_URL: z.string().url().optional(),
  LIBRETRANSLATE_API_KEY: z.string().optional(),
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function fail(scope: string, error: z.ZodError): never {
  const issues = error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  throw new Error(`Invalid ${scope} environment variables: ${issues}. See .env.example.`);
}

let publicCache: PublicEnv | undefined;
export function publicEnv(): PublicEnv {
  if (publicCache) return publicCache;
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_GOOGLE_AUTH_ENABLED: process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED || undefined,
    NEXT_PUBLIC_GITHUB_URL: process.env.NEXT_PUBLIC_GITHUB_URL || undefined,
    NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL || undefined,
  });
  if (!parsed.success) fail("public", parsed.error);
  publicCache = parsed.data;
  return publicCache;
}

let serverCache: ServerEnv | undefined;
export function serverEnv(): ServerEnv {
  if (typeof window !== "undefined") throw new Error("serverEnv() must not be called in the browser");
  if (serverCache) return serverCache;
  const parsed = serverSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
    IP_HASH_SALT: process.env.IP_HASH_SALT,
    LIBRETRANSLATE_URL: process.env.LIBRETRANSLATE_URL || undefined,
    LIBRETRANSLATE_API_KEY: process.env.LIBRETRANSLATE_API_KEY || undefined,
  });
  if (!parsed.success) fail("server", parsed.error);
  serverCache = parsed.data;
  return serverCache;
}

/** Non-throwing values safe to use while rendering static chrome. */
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const githubUrl = () => process.env.NEXT_PUBLIC_GITHUB_URL || "https://github.com/abhinav-tarkar/buy-me-a-tofu";
export const contactEmail = () => process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@example.com";
export const googleAuthEnabled = () => process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true";
export const translationApiEnabled = () => Boolean(process.env.LIBRETRANSLATE_URL);
export const isSupabaseConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
