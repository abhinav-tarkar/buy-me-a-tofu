# Payments

Buy Me a Tofu **never holds money**. Each creator receives payments directly, in one of two modes they choose in *Dashboard → Payments*.

| | Razorpay (recommended) | Direct UPI |
| --- | --- | --- |
| Supporter pays with | UPI (intent on mobile, QR on desktop), Google Pay, PhonePe, Paytm, other UPI apps, cards, netbanking, wallets | Any UPI app via QR / `upi://` link |
| Verification | Automatic: HMAC signature + Razorpay API re-check + signed webhooks | **Manual**: creator confirms after checking their bank |
| Fees | Razorpay's fee (standard plan is typically 2% + 18% GST, check your own pricing), deducted from the creator's settlement | None |
| Creator needs | Razorpay account with KYC approved | A UPI ID |
| Refunds | Creator issues from the Razorpay dashboard; the webhook marks it refunded | Creator sends money back manually |

The platform fee is **zero**. The support form shows the supporter the exact amount they pay and an estimate of the gateway fee the creator will absorb (Terms §2).

## Why per-creator gateway accounts?

If the platform collected money and paid it out to creators, it would be acting as an intermediary for funds. In India that is regulated, so you'd typically need a registered business plus a marketplace product from a licensed payment aggregator (such as Razorpay Route) or your own authorisation. Using each creator's own account avoids that and keeps the project free to run. *This is not legal advice; consult a professional before operating a public instance.* The provider interface (`src/lib/payments/types.ts`) is ready for a marketplace or split-payment provider if you go that way later.

## Razorpay setup (for creators)

1. Sign up at Razorpay and complete KYC/activation. You can start with **Test Mode** keys.
2. **API keys:** in the Razorpay Dashboard, generate an API key pair (Key ID `rzp_test_…`/`rzp_live_…` and Key Secret).
3. **Auto-capture:** make sure payments are captured automatically, which is Razorpay's default for most accounts. Verify it in your payment capture settings. Payments left in `authorized` stay `pending` here until captured.
4. In **Buy Me a Tofu → Dashboard → Payments**, enter Key ID, Key Secret and a **webhook secret** you invent (a long random string). Click *Save and verify*. We call Razorpay with your keys to confirm they work before saving.
5. **Webhook:** copy the webhook URL shown on that page. In Razorpay Dashboard → Webhooks, add it with the **same secret** and these events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`.
6. Make a small test payment with test keys, then switch to live keys.

Secrets are encrypted with AES-256-GCM before storage and never sent back to the browser. Leave a secret field blank to keep the saved value.

### Test cards / UPI

In Test Mode, use Razorpay's documented test card numbers and test UPI IDs (see Razorpay's "Test Card Details" and "Test UPI" documentation). Never use real cards in test mode.

## Direct UPI setup

Enter your UPI ID (e.g. `name@okaxis`) and the name shown in UPI apps. Supporters scan the QR or tap *Open UPI app*, pay, then press *I've paid* (optionally entering the UTR).

The contribution then shows in *Dashboard → Contributions* as **pending** with an "Awaiting your confirmation" count. Confirm **only after you see the money in your bank**.

Unclaimed direct-UPI intents expire after 24 h.

> A UPI QR or intent never proves that payment happened. That's why these contributions are labelled "confirmed by creator" and are never auto-marked successful.

## Statuses

`pending → successful` (gateway captured or creator confirmed) · `pending → failed` (gateway failure, expiry, creator says not received) · `failed → successful` (late capture) · `successful → refunded` (full refund only).

The database trigger enforces these rules and keeps totals correct. Partial refunds are not reflected in the status; see the Razorpay dashboard for those.

## Adding another provider

1. Implement `PaymentProvider` in `src/lib/payments/<name>.ts` (create order, verify signature, fetch payment, verify and parse webhook, test credentials).
2. Register it in `registry.ts`, add a `payment_mode` enum value via a new migration, and add the credential columns.
3. Add a webhook route `src/app/api/webhooks/<name>/[token]/route.ts` mirroring the Razorpay one.
4. Write unit tests like `tests/unit/razorpay.test.ts`.
