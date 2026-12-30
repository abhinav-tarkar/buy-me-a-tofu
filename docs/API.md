# HTTP API

All endpoints are JSON over HTTPS and return `Cache-Control: no-store`. State-changing endpoints called from the browser require a same-origin `Origin` header (CSRF protection). Errors look like `{ "error": "<code>" }`. Bodies are strict: an unexpected field returns `422 invalid_input`, and an oversized body returns `413 payload_too_large`.

Most account actions (login, signup, profile and payment settings, admin) are **Server Actions**, not public REST endpoints. They are protected by Next.js's built-in Origin check plus the same authorization helpers.

## Contributions

### `POST /api/contributions`
Start a contribution. Anyone can call it; no account is needed. Rate limit: 12/min per IP.

```json
{
  "username": "asha",
  "amountPaise": 5000,
  "supporterName": "Ravi",
  "message": "Love your work!",
  "isAnonymous": false,
  "idempotencyKey": "4b3f8a3e-2b8d-4a50-9c1e-6a5d3c2b1a00"
}
```

`201` response, Razorpay mode:
```json
{ "reference": "TOFU-7KQ2-M9XA-P4RT", "mode": "razorpay", "status": "pending",
  "razorpay": { "keyId": "rzp_live_…", "orderId": "order_…", "amountPaise": 5000, "currency": "INR", "creatorName": "Asha" } }
```
Direct-UPI mode returns `upi: { uri, qrSvg, vpa, payeeName }` instead.

Re-sending the same `idempotencyKey` returns the same contribution and order. Reusing a key with a different amount or creator returns `400 invalid_state`.

Errors: `403 forbidden_origin`, `422 invalid_input`, `429 rate_limited`, `409 creator_unavailable`, `502 provider_error`.

### `POST /api/contributions/verify`
Razorpay checkout callback. The server verifies the HMAC signature **and** fetches the payment from Razorpay.

```json
{ "reference": "TOFU-…", "razorpay_order_id": "order_…", "razorpay_payment_id": "pay_…", "razorpay_signature": "<hex>" }
```
Returns `{ "reference", "status" }`. `202` with `pending` means the server couldn't reach the gateway; the webhook will finalise it.

### `GET /api/contributions/{reference}/status`
Polled by the receipt page. Returns `{ "status": "pending|successful|failed|refunded", "claimed": boolean }`. Rate limit: 60/min per IP.

### `POST /api/contributions/{reference}/claim`
Direct UPI only. The supporter reports payment, with an optional UTR: `{ "utr": "412345678901" }`. This does **not** mark the contribution successful; the creator must confirm.

## Webhooks

### `POST /api/webhooks/razorpay/{webhookToken}`
One URL per creator, shown in *Dashboard → Payments*. Authenticated only by `X-Razorpay-Signature` (HMAC-SHA256 of the raw body with the creator's webhook secret). De-duplicated by `X-Razorpay-Event-Id`.

Handled events: `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`. Others are acknowledged and ignored.

| Response | Meaning |
| --- | --- |
| `200 {ok, outcome}` | processed / duplicate / ignored |
| `401` | bad signature |
| `404` | unknown token |
| `500` | transient failure (Razorpay retries) |

## Dashboard

### `GET /api/dashboard/export?status=successful`
CSV of the signed-in creator's contributions (RLS-scoped, max 10,000 rows, formula-injection safe). Rate limit: 10 per 5 min.

## Utilities

### `POST /api/translate`
Optional (needs `LIBRETRANSLATE_URL`). Body: `{ "text": "…", "target": "hi" }`, returns `{ "translatedText": "…" }`. Results are cached for 24 h. Rate limit: 20/min per IP. Returns `501` when not configured.

### `GET /api/health`
`200 { status: "ok", database: "ok", latencyMs }` or `503` when the database is unreachable.

## Auth routes

| Route | Purpose |
| --- | --- |
| `GET /auth/callback?code=…&next=/path` | OAuth and PKCE email-link exchange |
| `GET /auth/confirm?token_hash=…&type=signup|recovery&next=/path` | token-hash email templates |
| `POST /auth/signout` | sign out (POST only, same-origin) |

`next` only accepts same-site relative paths.
