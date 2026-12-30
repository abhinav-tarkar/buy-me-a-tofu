import { isValidReference } from "@/lib/reference";
import { claimUpiSchema } from "@/lib/validation";
import { errorJson, json, PayloadTooLargeError, readJson, rejectCrossOrigin, requestIpHash } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { claimUpiPayment, PaymentFlowError } from "@/lib/payments/service";
import { logger } from "@/lib/logger";

/** Direct UPI: supporter reports they have paid. Does NOT mark it successful. */
export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  const { reference } = await params;
  if (!isValidReference(reference)) return errorJson("not_found", 404);
  const { ipHash } = await requestIpHash(request);
  if (!(await rateLimit("claimUpi", ipHash))) return errorJson("rate_limited", 429);

  let body: unknown;
  try {
    body = await readJson(request, 2048);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return errorJson("payload_too_large", 413);
    return errorJson("invalid_json", 400);
  }
  const parsed = claimUpiSchema.safeParse(body);
  if (!parsed.success) return errorJson("invalid_input", 422);

  try {
    await claimUpiPayment(reference, parsed.data.utr);
    return json({ reference, status: "pending", claimed: true });
  } catch (error) {
    if (error instanceof PaymentFlowError) return errorJson(error.code, 409);
    logger.error("claim_upi_failed", { error });
    return errorJson("server_error", 500);
  }
}
