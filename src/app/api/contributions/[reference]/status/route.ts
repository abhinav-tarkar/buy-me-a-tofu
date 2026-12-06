import { isValidReference } from "@/lib/reference";
import { errorJson, json, requestIpHash } from "@/lib/http";
import { rateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

/** Polled by the receipt page while a payment is being confirmed. */
export async function GET(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  if (!isValidReference(reference)) return errorJson("not_found", 404);
  const { ipHash } = await requestIpHash(request);
  if (!(await rateLimit("statusPoll", ipHash))) return errorJson("rate_limited", 429);

  const { data } = await createAdminClient()
    .from("contributions")
    .select("status, supporter_claimed_at")
    .eq("reference", reference)
    .maybeSingle<{ status: string; supporter_claimed_at: string | null }>();
  if (!data) return errorJson("not_found", 404);
  return json({ status: data.status, claimed: Boolean(data.supporter_claimed_at) });
}
