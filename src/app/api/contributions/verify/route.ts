import { verifyRazorpaySchema } from "@/lib/validation";
import { errorJson, json, PayloadTooLargeError, readJson, rejectCrossOrigin, requestIpHash } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { PaymentFlowError, verifyRazorpayCheckout } from "@/lib/payments/service";
import { logger } from "@/lib/logger";

export async function POST(request: Request) {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  const { ipHash } = await requestIpHash(request);
  if (!(await rateLimit("verifyContribution", ipHash))) return errorJson("rate_limited", 429);

  let body: unknown;
  try {
    body = await readJson(request);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return errorJson("payload_too_large", 413);
    return errorJson("invalid_json", 400);
  }
  const parsed = verifyRazorpaySchema.safeParse(body);
  if (!parsed.success) return errorJson("invalid_input", 422);

  try {
    const status = await verifyRazorpayCheckout(parsed.data);
    return json({ reference: parsed.data.reference, status });
  } catch (error) {
    if (error instanceof PaymentFlowError) {
      return errorJson(error.code, error.code === "not_found" ? 404 : 400);
    }
    logger.error("verify_contribution_failed", { error });
    // The webhook will still finalise the payment; tell the client to poll.
    return json({ reference: parsed.data.reference, status: "pending" }, { status: 202 });
  }
}
