/**
 * Builds a UPI deep link (NPCI "upi://pay" format) used for the QR code and
 * the "Open UPI app" button in direct-UPI mode. The `tr` field carries our
 * transaction reference so the creator can match payments.
 *
 * NOTE: a UPI intent/QR alone NEVER proves payment. Direct-UPI contributions
 * stay "pending" until the creator confirms receipt.
 */
export function buildUpiUri(opts: { vpa: string; payeeName: string; amountPaise: number; reference: string; note?: string }): string {
  const params = new URLSearchParams({
    pa: opts.vpa,
    pn: opts.payeeName.slice(0, 50),
    am: (opts.amountPaise / 100).toFixed(2),
    cu: "INR",
    tr: opts.reference,
    tn: (opts.note ?? `Buy Me a Tofu ${opts.reference}`).slice(0, 50),
  });
  // URLSearchParams encodes spaces as "+", which some UPI apps show literally.
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}
