import { razorpayProvider } from "./razorpay";
import type { PaymentProvider } from "./types";

const providers: Record<string, PaymentProvider> = {
  [razorpayProvider.id]: razorpayProvider,
};

export function getProvider(id: string): PaymentProvider {
  const p = providers[id];
  if (!p) throw new Error(`Unknown payment provider: ${id}`);
  return p;
}
