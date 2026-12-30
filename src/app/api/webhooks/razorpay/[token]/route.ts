import { NextResponse } from "next/server";
import { handleRazorpayWebhook } from "@/lib/payments/service";
import { PayloadTooLargeError, readTextLimited } from "@/lib/http";
import { logger } from "@/lib/logger";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY = 256 * 1024;

/**
 * Per-creator Razorpay webhook endpoint. No cookies, no CSRF token: the
 * request is authenticated solely by the HMAC signature over the raw body.
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!UUID.test(token)) return new NextResponse(null, { status: 404 });

  let rawBody: string;
  try {
    rawBody = await readTextLimited(request, MAX_BODY);
  } catch (error) {
    return new NextResponse(null, { status: error instanceof PayloadTooLargeError ? 413 : 400 });
  }

  try {
    const outcome = await handleRazorpayWebhook({
      webhookToken: token,
      rawBody,
      signature: request.headers.get("x-razorpay-signature"),
      eventIdHeader: request.headers.get("x-razorpay-event-id"),
    });
    switch (outcome) {
      case "unknown_account":
        return new NextResponse(null, { status: 404 });
      case "invalid_signature":
        return new NextResponse(null, { status: 401 });
      default:
        return NextResponse.json({ ok: true, outcome });
    }
  } catch (error) {
    logger.error("webhook_processing_failed", { error });
    // 5xx makes Razorpay retry with backoff.
    return new NextResponse(null, { status: 500 });
  }
}
