import { z } from "zod";
import { MAX_AMOUNT_PAISE, MIN_AMOUNT_PAISE } from "@/lib/money";
import { REFERENCE_PATTERN } from "@/lib/reference";
import { isLocale } from "@/i18n/config";

/** Strip control characters (except newlines in multi-line fields) and trim. */
export const cleanText = (max: number, multiline = false) =>
  z
    .string()
    .transform((s) => s.replace(multiline ? /[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, "").trim())
    .pipe(z.string().max(max));

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/);

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
// 72 bytes is the bcrypt input limit used by Supabase Auth.
export const passwordSchema = z.string().min(10).max(72);

export const amountPaiseSchema = z.number().int().min(MIN_AMOUNT_PAISE).max(MAX_AMOUNT_PAISE);

// Request bodies are strict: an unexpected field is a mistake or a probe, never something to ignore.
export const createContributionSchema = z.strictObject({
  username: usernameSchema,
  amountPaise: amountPaiseSchema,
  supporterName: cleanText(60).default(""),
  message: cleanText(500, true).default(""),
  isAnonymous: z.boolean().default(false),
  idempotencyKey: z.string().uuid(),
});
export type CreateContributionInput = z.infer<typeof createContributionSchema>;

export const verifyRazorpaySchema = z.object({
  reference: z.string().regex(REFERENCE_PATTERN),
  razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/),
  razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]{6,40}$/),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
});

export const claimUpiSchema = z.strictObject({
  utr: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{6,35}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

const httpsUrl = z
  .string()
  .trim()
  .max(300)
  .url()
  .refine((u) => {
    try {
      const p = new URL(u).protocol;
      return p === "https:" || p === "http:";
    } catch {
      return false;
    }
  }, "Only http(s) links are allowed");

export const profileLinkSchema = z.object({
  label: cleanText(40).pipe(z.string().min(1)),
  url: httpsUrl,
});

export const profileUpdateSchema = z.object({
  display_name: cleanText(60).pipe(z.string().min(1)),
  bio: cleanText(160),
  description: cleanText(2000, true),
  links: z.array(profileLinkSchema).max(8),
  suggested_amount_paise: amountPaiseSchema,
  preset_amounts_paise: z.array(amountPaiseSchema).min(1).max(4),
  thank_you_message: cleanText(280, true),
  accent: z.enum(["amber", "green", "rose", "blue", "violet"]),
});

export const razorpaySettingsSchema = z.object({
  keyId: z.string().trim().regex(/^rzp_(test|live)_[A-Za-z0-9]{8,32}$/),
  keySecret: z.string().trim().max(128).optional(),
  webhookSecret: z.string().trim().max(128).optional(),
});

export const upiSettingsSchema = z.object({
  vpa: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/),
  payeeName: cleanText(60).pipe(z.string().min(1)),
});

export const reportSchema = z.object({
  username: usernameSchema,
  reason: z.enum(["spam", "scam", "impersonation", "hate", "sexual", "illegal", "other"]),
  details: cleanText(1000, true).default(""),
});

export const translateSchema = z.strictObject({
  text: cleanText(2000, true).pipe(z.string().min(1)),
  target: z.string().refine(isLocale, "Unsupported language"),
});

export const displayNameSchema = cleanText(60);
export const contributionStatusSchema = z.enum(["pending", "successful", "failed", "refunded"]);

/** Admin actions: every field is checked, and free text is cleaned before it reaches the audit log. */
export const suspendSchema = z.strictObject({
  userId: z.string().uuid(),
  suspend: z.enum(["true", "false"]),
  reason: cleanText(200).default(""),
});
export const resolveReportSchema = z.strictObject({ id: z.string().uuid(), status: z.enum(["resolved", "dismissed"]) });
