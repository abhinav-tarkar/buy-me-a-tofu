import { createContributionSchema } from "@/lib/validation";
import { errorJson, json, PayloadTooLargeError, readJson, rejectCrossOrigin, requestIpHash } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { PaymentFlowError, startContribution } from "@/lib/payments/service";
import { getActiveUser } from "@/lib/auth";
import { logger } from "@/lib/logger";

export async function POST(request: Request) {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;

  const { ipHash } = await requestIpHash(request);
  if (!(await rateLimit("createContribution", ipHash))) return errorJson("rate_limited", 429);

  let body: unknown;
  try {
    body = await readJson(request);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return errorJson("payload_too_large", 413);
    return errorJson("invalid_json", 400);
  }
  const parsed = createContributionSchema.safeParse(body);
  if (!parsed.success) return errorJson("invalid_input", 422);

  try {
    const user = await getActiveUser();
    const result = await startContribution(parsed.data, { ipHash, supporterUserId: user?.id ?? null });
    return json(result, { status: 201 });
  } catch (error) {
    if (error instanceof PaymentFlowError) {
      const status = error.code === "creator_unavailable" ? 409 : error.code === "provider_error" ? 502 : 400;
      return errorJson(error.code, status);
    }
    logger.error("create_contribution_failed", { error });
    return errorJson("server_error", 500);
  }
}
