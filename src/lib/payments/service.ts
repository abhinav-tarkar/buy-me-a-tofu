import "server-only";
import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";
import { decryptSecret } from "@/lib/security/crypto";
import { generateReference } from "@/lib/reference";
import { buildUpiUri } from "@/lib/upi";
import { logger } from "@/lib/logger";
import { audit } from "@/lib/audit";
import type { CreateContributionInput } from "@/lib/validation";
import type { Contribution, ContributionStatus, PaymentMode } from "@/lib/types";
import { revalidateTag } from "next/cache";
import { creatorTag, usernameTag } from "@/lib/data/public";
import { getProvider } from "./registry";
import { decideTransition } from "./state";
import { PaymentProviderError, type PaymentEvent, type ProviderCredentials } from "./types";

export class PaymentFlowError extends Error {
  constructor(readonly code: "creator_unavailable" | "not_found" | "invalid_state" | "verification_failed" | "provider_error", message?: string) {
    super(message ?? code);
    this.name = "PaymentFlowError";
  }
}

interface PaymentAccountRow {
  creator_id: string;
  razorpay_key_id: string | null;
  razorpay_key_secret_enc: string | null;
  razorpay_webhook_secret_enc: string | null;
  upi_vpa: string | null;
  upi_payee_name: string | null;
  webhook_token: string;
}

const CONTRIBUTION_COLUMNS =
  "id, reference, creator_id, supporter_user_id, supporter_name, message, is_anonymous, amount_paise, currency, status, mode, verification, provider_order_id, provider_payment_id, upi_utr, supporter_claimed_at, failure_reason, created_at, paid_at, refunded_at";

async function razorpayCredentials(account: PaymentAccountRow): Promise<ProviderCredentials> {
  if (!account.razorpay_key_id || !account.razorpay_key_secret_enc) {
    throw new PaymentFlowError("creator_unavailable", "Razorpay not configured");
  }
  const key = serverEnv().ENCRYPTION_KEY;
  return {
    keyId: account.razorpay_key_id,
    keySecret: await decryptSecret(account.razorpay_key_secret_enc, key),
    webhookSecret: account.razorpay_webhook_secret_enc
      ? await decryptSecret(account.razorpay_webhook_secret_enc, key)
      : undefined,
  };
}

async function loadAccount(creatorId: string): Promise<PaymentAccountRow | null> {
  const { data, error } = await createAdminClient()
    .from("payment_accounts")
    .select("creator_id, razorpay_key_id, razorpay_key_secret_enc, razorpay_webhook_secret_enc, upi_vpa, upi_payee_name, webhook_token")
    .eq("creator_id", creatorId)
    .maybeSingle<PaymentAccountRow>();
  if (error) throw error;
  return data;
}

export interface StartPaymentResult {
  reference: string;
  mode: PaymentMode;
  status: ContributionStatus;
  razorpay?: { keyId: string; orderId: string; amountPaise: number; currency: string; creatorName: string };
  upi?: { uri: string; qrSvg: string; vpa: string; payeeName: string };
}

async function upiPayload(account: PaymentAccountRow, amountPaise: number, reference: string) {
  if (!account.upi_vpa || !account.upi_payee_name) throw new PaymentFlowError("creator_unavailable");
  const uri = buildUpiUri({ vpa: account.upi_vpa, payeeName: account.upi_payee_name, amountPaise, reference });
  const qrSvg = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M", width: 240 });
  return { uri, qrSvg, vpa: account.upi_vpa, payeeName: account.upi_payee_name };
}

/**
 * Step 1 of a contribution. Idempotent: the client sends a UUID idempotency
 * key, and a retried request returns the original contribution/order.
 */
export async function startContribution(
  input: CreateContributionInput,
  ctx: { ipHash: string | null; supporterUserId: string | null },
): Promise<StartPaymentResult> {
  const db = createAdminClient();

  const { data: creator, error: creatorErr } = await db
    .from("profiles")
    .select("id, username, display_name, role, is_suspended, payment_mode")
    .eq("username", input.username)
    .maybeSingle<{ id: string; username: string; display_name: string; role: string; is_suspended: boolean; payment_mode: PaymentMode | null }>();
  if (creatorErr) throw creatorErr;
  if (!creator || creator.is_suspended || !creator.payment_mode || (creator.role !== "creator" && creator.role !== "admin")) {
    throw new PaymentFlowError("creator_unavailable");
  }
  if (ctx.supporterUserId && ctx.supporterUserId === creator.id) {
    throw new PaymentFlowError("invalid_state", "Creators cannot support themselves");
  }

  const account = await loadAccount(creator.id);
  if (!account) throw new PaymentFlowError("creator_unavailable");

  // Idempotent replay: same key returns the same contribution.
  const { data: existing } = await db
    .from("contributions")
    .select(CONTRIBUTION_COLUMNS)
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle<Contribution>();
  if (existing) {
    if (existing.creator_id !== creator.id || existing.amount_paise !== input.amountPaise) {
      throw new PaymentFlowError("invalid_state", "Idempotency key reused with different parameters");
    }
    return buildStartResult(existing, account, creator.display_name || creator.username);
  }

  const reference = generateReference();
  const { data: inserted, error: insertErr } = await db
    .from("contributions")
    .insert({
      reference,
      creator_id: creator.id,
      supporter_user_id: ctx.supporterUserId,
      supporter_name: input.isAnonymous ? "" : input.supporterName,
      message: input.message,
      is_anonymous: input.isAnonymous,
      amount_paise: input.amountPaise,
      currency: "INR",
      mode: creator.payment_mode,
      provider: creator.payment_mode === "razorpay" ? "razorpay" : null,
      idempotency_key: input.idempotencyKey,
      ip_hash: ctx.ipHash,
    })
    .select(CONTRIBUTION_COLUMNS)
    .single<Contribution>();

  if (insertErr) {
    // Concurrent duplicate submit with the same idempotency key.
    if (insertErr.code === "23505") {
      const { data: dup } = await db
        .from("contributions")
        .select(CONTRIBUTION_COLUMNS)
        .eq("idempotency_key", input.idempotencyKey)
        .single<Contribution>();
      if (dup) return buildStartResult(dup, account, creator.display_name || creator.username);
    }
    throw insertErr;
  }

  if (creator.payment_mode === "razorpay") {
    try {
      const creds = await razorpayCredentials(account);
      const order = await getProvider("razorpay").createOrder(creds, {
        amountPaise: input.amountPaise,
        currency: "INR",
        reference,
      });
      if (order.amountPaise !== input.amountPaise) throw new PaymentProviderError("Order amount mismatch");
      const { data: updated, error: updErr } = await db
        .from("contributions")
        .update({ provider_order_id: order.orderId })
        .eq("id", inserted.id)
        .select(CONTRIBUTION_COLUMNS)
        .single<Contribution>();
      if (updErr) throw updErr;
      return buildStartResult(updated, account, creator.display_name || creator.username);
    } catch (error) {
      logger.error("razorpay_order_failed", { reference, error });
      await db
        .from("contributions")
        .update({ status: "failed", failure_reason: "order_creation_failed" })
        .eq("id", inserted.id)
        .eq("status", "pending");
      throw new PaymentFlowError("provider_error");
    }
  }

  return buildStartResult(inserted, account, creator.display_name || creator.username);
}

async function buildStartResult(c: Contribution, account: PaymentAccountRow, creatorName: string): Promise<StartPaymentResult> {
  const base = { reference: c.reference, mode: c.mode, status: c.status };
  if (c.mode === "razorpay") {
    if (!c.provider_order_id || !account.razorpay_key_id) throw new PaymentFlowError("provider_error");
    return {
      ...base,
      razorpay: {
        keyId: account.razorpay_key_id,
        orderId: c.provider_order_id,
        amountPaise: c.amount_paise,
        currency: c.currency,
        creatorName,
      },
    };
  }
  return { ...base, upi: await upiPayload(account, c.amount_paise, c.reference) };
}

async function applyEvent(contribution: Contribution & { creator_id: string }, event: PaymentEvent): Promise<ContributionStatus> {
  const decision = decideTransition(contribution, event);
  if (decision.action === "reject") {
    logger.error("payment_event_rejected", { reference: contribution.reference, reason: decision.reason, event: event.kind });
    throw new PaymentFlowError("verification_failed", decision.reason);
  }
  if (decision.action === "noop") return contribution.status;

  const { data, error } = await createAdminClient()
    .from("contributions")
    .update({ status: decision.to, ...decision.patch })
    .eq("id", contribution.id)
    .in("status", decision.fromStatuses)
    .select("status")
    .maybeSingle<{ status: ContributionStatus }>();
  if (error) throw error;
  if (!data) {
    // Lost a race with another worker; re-read the authoritative status.
    const { data: fresh } = await createAdminClient()
      .from("contributions")
      .select("status")
      .eq("id", contribution.id)
      .single<{ status: ContributionStatus }>();
    return fresh?.status ?? contribution.status;
  }
  logger.info("contribution_status_changed", { reference: contribution.reference, to: data.status });
  await invalidateCreator(contribution.creator_id);
  return data.status;
}

/**
 * Step 2 (Razorpay): the browser hands us the checkout response. We verify
 * the HMAC signature AND re-fetch the payment from Razorpay's API before
 * marking anything successful. Client-side "success" is never trusted.
 */
export async function verifyRazorpayCheckout(input: {
  reference: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<ContributionStatus> {
  const db = createAdminClient();
  const { data: c } = await db
    .from("contributions")
    .select(CONTRIBUTION_COLUMNS)
    .eq("reference", input.reference)
    .maybeSingle<Contribution>();
  if (!c || c.mode !== "razorpay") throw new PaymentFlowError("not_found");
  if (c.provider_order_id !== input.razorpay_order_id) throw new PaymentFlowError("verification_failed", "order mismatch");
  if (c.status === "successful" || c.status === "refunded") return c.status;

  const account = await loadAccount(c.creator_id);
  if (!account) throw new PaymentFlowError("creator_unavailable");
  const creds = await razorpayCredentials(account);
  const provider = getProvider("razorpay");

  const signatureOk = await provider.verifyCheckoutSignature(creds, input.razorpay_order_id, input.razorpay_payment_id, input.razorpay_signature);
  if (!signatureOk) {
    await audit({ actorId: null, action: "contribution.signature_mismatch", targetType: "contribution", targetId: c.reference });
    throw new PaymentFlowError("verification_failed", "bad signature");
  }

  const payment = await provider.fetchPayment(creds, input.razorpay_payment_id);
  if (payment.orderId !== c.provider_order_id) throw new PaymentFlowError("verification_failed", "payment/order mismatch");

  if (payment.status === "captured") {
    return applyEvent(c, {
      kind: "payment_captured",
      eventId: `verify:${payment.paymentId}`,
      orderId: input.razorpay_order_id,
      paymentId: payment.paymentId,
      amountPaise: payment.amountPaise,
      currency: payment.currency,
    });
  }
  if (payment.status === "failed") {
    return applyEvent(c, { kind: "payment_failed", eventId: `verify:${payment.paymentId}`, orderId: input.razorpay_order_id, paymentId: payment.paymentId });
  }
  // "authorized" (awaiting capture) or "created": the webhook will finalise it.
  return c.status;
}

async function invalidateCreator(creatorId: string) {
  try {
    revalidateTag(creatorTag(creatorId), "max");
    revalidateTag("explore", "max");
    const { data } = await createAdminClient()
      .from("profiles")
      .select("username")
      .eq("id", creatorId)
      .maybeSingle<{ username: string | null }>();
    if (data?.username) revalidateTag(usernameTag(data.username), "max");
  } catch {
    /* outside a request scope (e.g. tests) */
  }
}

export type WebhookOutcome = "processed" | "duplicate" | "ignored" | "invalid_signature" | "unknown_account";

/**
 * Razorpay webhook handler. Signature is verified over the RAW body with the
 * creator's webhook secret; the event id is recorded so replays are no-ops.
 */
export async function handleRazorpayWebhook(params: {
  webhookToken: string;
  rawBody: string;
  signature: string | null;
  eventIdHeader: string | null;
}): Promise<WebhookOutcome> {
  const db = createAdminClient();
  const { data: account } = await db
    .from("payment_accounts")
    .select("creator_id, razorpay_key_id, razorpay_key_secret_enc, razorpay_webhook_secret_enc, upi_vpa, upi_payee_name, webhook_token")
    .eq("webhook_token", params.webhookToken)
    .maybeSingle<PaymentAccountRow>();
  if (!account || !account.razorpay_webhook_secret_enc) return "unknown_account";

  const secret = await decryptSecret(account.razorpay_webhook_secret_enc, serverEnv().ENCRYPTION_KEY);
  const provider = getProvider("razorpay");
  const valid = await provider.verifyWebhookSignature(secret, params.rawBody, params.signature ?? "");
  if (!valid) {
    await audit({ actorId: null, action: "webhook.signature_invalid", targetType: "creator", targetId: account.creator_id, ipHash: null });
    return "invalid_signature";
  }

  const event = provider.parseWebhook(params.rawBody, params.eventIdHeader);

  // Replay protection: first writer wins.
  const { error: dedupeErr } = await db.from("webhook_events").insert({
    provider: "razorpay",
    event_id: event.eventId,
    event_type: event.kind,
    creator_id: account.creator_id,
  });
  if (dedupeErr) {
    if (dedupeErr.code === "23505") return "duplicate";
    throw dedupeErr;
  }

  try {
    if (event.kind === "ignored") return "ignored";

    let query = db.from("contributions").select(CONTRIBUTION_COLUMNS).eq("creator_id", account.creator_id);
    query = event.kind === "refunded" ? query.eq("provider_payment_id", event.paymentId) : query.eq("provider_order_id", event.orderId);
    const { data: c } = await query.maybeSingle<Contribution>();
    if (!c) {
      logger.warn("webhook_contribution_not_found", { kind: event.kind });
      return "ignored";
    }
    await applyEvent(c, event);
    return "processed";
  } catch (error) {
    // Allow the gateway's retry to re-process this event.
    await db.from("webhook_events").delete().eq("provider", "razorpay").eq("event_id", event.eventId);
    throw error;
  }
}

/** Direct UPI: supporter says they've paid (optionally with UTR). Stays pending. */
export async function claimUpiPayment(reference: string, utr: string | undefined): Promise<void> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("contributions")
    .update({ supporter_claimed_at: new Date().toISOString(), ...(utr ? { upi_utr: utr } : {}) })
    .eq("reference", reference)
    .eq("mode", "upi_direct")
    .eq("status", "pending")
    .is("supporter_claimed_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new PaymentFlowError("invalid_state");
}

/** Direct UPI: the creator confirms (or rejects) after checking their bank. */
export async function creatorConfirmUpi(contributionId: string, creatorId: string, received: boolean): Promise<void> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("contributions")
    .update(
      received
        ? { status: "successful", verification: "creator_confirmed" }
        : { status: "failed", failure_reason: "creator_not_received" },
    )
    .eq("id", contributionId)
    .eq("creator_id", creatorId)
    .eq("mode", "upi_direct")
    .eq("status", "pending")
    .select("reference")
    .maybeSingle<{ reference: string }>();
  if (error) throw error;
  if (!data) throw new PaymentFlowError("invalid_state");
  await invalidateCreator(creatorId);
  await audit({
    actorId: creatorId,
    action: received ? "contribution.creator_confirmed" : "contribution.creator_rejected",
    targetType: "contribution",
    targetId: data.reference,
  });
}

export async function testRazorpayCredentials(keyId: string, keySecret: string): Promise<boolean> {
  return getProvider("razorpay").testCredentials({ keyId, keySecret });
}
