/**
 * All money is stored as integer paise (1 INR = 100 paise) to avoid floating
 * point errors. Limits are enforced again in the database.
 */
export const MIN_AMOUNT_PAISE = 1_000; // ₹10
export const MAX_AMOUNT_PAISE = 10_000_000; // ₹1,00,000
export const DEFAULT_PRESETS_PAISE = [2_000, 5_000, 10_000];

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function formatMoney(paise: number, locale = "en-IN", currency = "INR"): string {
  const rupees = paiseToRupees(paise);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    }).format(rupees);
  } catch {
    return `₹${rupees.toFixed(2)}`;
  }
}

export function isValidAmount(paise: number): boolean {
  return Number.isInteger(paise) && paise >= MIN_AMOUNT_PAISE && paise <= MAX_AMOUNT_PAISE;
}

/** Typical Razorpay standard fee: 2% platform fee + 18% GST on the fee. Display-only estimate. */
export const RAZORPAY_ESTIMATED_FEE_RATE = 0.0236;

export function estimateGatewayFee(paise: number): number {
  return Math.round(paise * RAZORPAY_ESTIMATED_FEE_RATE);
}
