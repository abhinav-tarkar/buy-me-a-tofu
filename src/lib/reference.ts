// Crockford-style alphabet without ambiguous characters (no 0/O, 1/I/L).
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/**
 * Generates an unguessable transaction reference such as `TOFU-7KQ2-M9XA-P4RT`.
 * 12 random characters from a 31-symbol alphabet ≈ 59 bits of entropy, which
 * makes receipt URLs safe to share as capability links.
 */
export function generateReference(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) {
    // Rejection-free mapping is slightly biased; 256 % 31 = 8 gives a negligible
    // bias that does not matter for an identifier.
    out += ALPHABET[b % ALPHABET.length];
  }
  return `TOFU-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

export const REFERENCE_PATTERN = /^TOFU-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;

export function isValidReference(value: string): boolean {
  return REFERENCE_PATTERN.test(value);
}
