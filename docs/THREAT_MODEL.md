# Threat model and security review

Version 1 · December 2026 · Method: assets → actors → trust boundaries → STRIDE threats → mitigations → residual risk.

**No system is completely secure.** This document records what we defend against, how, and what remains. Re-review it before production launch and after any change to auth, payments, RLS or CSP. An independent review or penetration test is recommended before handling significant volume.

## Assets

1. Supporters' and creators' personal data: emails, names, messages, IP hashes.
2. Payment integrity: correct status and amount of each contribution, creator totals.
3. Creators' gateway credentials (Razorpay key secret, webhook secret).
4. Platform secrets: Supabase service-role key, `ENCRYPTION_KEY`, `IP_HASH_SALT`.
5. Account access (creator and admin sessions).
6. Availability of creator pages and checkout.

## Actors

Anonymous visitors · supporters · creators · admins · malicious users and fraudsters · automated bots · a compromised creator account · a compromised dependency · the payment gateway (trusted, but its callbacks must be verified).

## Trust boundaries

Browser ↔ app (HTTPS, untrusted input) · app ↔ Supabase (service role = full trust; anon key + JWT = RLS) · app ↔ Razorpay API (outbound, credentialed) · Razorpay → webhook (inbound, signature-authenticated) · browser ↔ Razorpay Checkout (third-party iframe) · browser → Supabase Storage (direct upload, policy-restricted).

## STRIDE analysis

| # | Threat | Mitigation | Residual risk |
| --- | --- | --- | --- |
| S1 | Spoofed payment success from the browser | Server verifies HMAC (`order|payment`) **and** fetches the payment from Razorpay, matching order, amount and currency (`verifyRazorpayCheckout`) | Low |
| S2 | Forged webhook | HMAC-SHA256 over raw body with the per-creator secret; constant-time compare; unknown token → 404 | Low |
| S3 | Session theft / account takeover | Supabase Auth, HttpOnly cookies, `getClaims` JWT verification, login rate limits (per IP + per account), generic errors, email verification | Medium: no MFA yet (Supabase supports TOTP; future work) |
| S4 | Credential stuffing | Rate limits; leaked-password protection when the plan allows | Medium: consider Cloudflare Turnstile on auth forms |
| T1 | Tampering with amount or creator after order | Amount is fixed at order creation; DB trigger forbids changing amount, creator or reference; capture must match amount | Low |
| T2 | Replay of webhooks or verify calls | `webhook_events` PK on event id; idempotent state machine that never downgrades | Low |
| T3 | Duplicate orders from double-click or retry | Client idempotency key (UUID) + unique constraint; same key returns the same order | Low |
| T4 | Privilege escalation via profile update | Column-level GRANTs (role, suspension, totals, username, payment_mode not updatable by users); SQL tests prove it | Low |
| T5 | Mass assignment in server actions | Explicit zod schemas; only whitelisted fields passed to updates | Low |
| T6 | Malicious image URLs or stored XSS via profile | Image URLs must be inside the user's own storage folder; links restricted to http(s) with `rel="noopener noreferrer nofollow ugc"`; React escaping; no `dangerouslySetInnerHTML`; strict CSP | Low |
| R1 | Repudiation of admin or creator actions | Append-only `audit_logs` (insert via service role only), with actor, action, target, IP hash | Low (admins with DB access could still alter logs; ship logs externally for stronger guarantees) |
| I1 | Data leakage through API or DB | RLS on every table; public reads limited to public columns; anonymous supporter names never sent to the client | Low |
| I2 | Gateway secret exposure | AES-256-GCM at rest, never returned to the browser, decrypted only in memory per request | Medium: a server compromise with `ENCRYPTION_KEY` exposes secrets; rotate on incident |
| I3 | Service-role key leak | `server-only` guard prevents client bundling; key only in host secrets | Medium: anyone with host access holds full DB access (inherent) |
| I4 | Receipt enumeration | References have ~59 bits of entropy; receipts show no supporter identity; `noindex`; status endpoint rate-limited | Low |
| I5 | Account enumeration | Generic login errors; signup and reset show the same message for existing and new emails | Low |
| I6 | Secrets in logs | Logger redacts keys matching secret/token/password/key/signature/otp/pin | Low |
| D1 | Request floods | DB-backed rate limits on all write and expensive endpoints; recommend Cloudflare in front | Low to medium: on DB errors each server falls back to its own counter with the same limits, so several servers allow several times the limit; at very high scale move to an edge limiter |
| D2 | Oversized payloads | JSON body caps (2–16 KB, webhooks 256 KB); field length limits in zod and DB | Low |
| D3 | Expensive search | Search input reduced to letters/digits/space/`-_`, trigram indexes, pagination capped, 60 s cache | Low |
| E1 | CSRF | Server Actions' built-in Origin check; Origin/`Sec-Fetch-Site` check on JSON routes; SameSite=Lax cookies; POST-only sign-out | Low |
| E2 | Open redirect | `safeRedirectPath` allows only same-site relative paths | Low |
| E3 | Clickjacking | `frame-ancestors 'none'` + `X-Frame-Options: DENY` | Low |
| E4 | Admin abuse or compromise | Admin role only via SQL; admins can't suspend themselves or other admins; suspension also bans the user in Supabase Auth; all admin actions audited | Medium: enforce strong passwords and MFA for admins |
| E5 | Direct-UPI fraud (fake "I've paid") | Never auto-success; labelled "confirmed by creator"; creators warned to check their bank | Medium: inherent to UPI without a gateway |

## Other residual risks and decisions

- **CSP `style-src 'unsafe-inline'`**: needed for inline style attributes from React and the Razorpay widget. Script injection is still blocked by the nonce-based `script-src`. CSS-only injection risk is accepted.
- **Third-party checkout:** Razorpay's script runs on the support page (allowed via `strict-dynamic` from our nonced bundle). A compromise of Razorpay's CDN would affect checkout. This is accepted, as for any gateway integration.
- **No CAPTCHA by default** (keeps it free and accessible). Add Cloudflare Turnstile if bots appear.
- **Financial record retention:** contributions use `ON DELETE RESTRICT` on the creator, so deleting an auth user with contributions fails by design. Suspend instead, and handle data-deletion requests per your legal obligations.
- **Regulatory:** the platform doesn't collect or hold funds (per-creator gateway accounts). Operating a public instance may still have legal, tax and data-protection obligations (e.g. India's DPDP Act). Get professional advice.
- **Translations** are drafts. A wrong translation of a payment message could mislead users. Native-speaker review is tracked in docs/I18N.md.

## Verification performed

- Unit tests: signature verification (valid, replayed onto another order, wrong secret), webhook parsing, state machine (duplicates, out-of-order, amount tampering), CSRF origin checks, open redirects, CSV injection, encryption tamper detection, input validation.
- SQL tests on Postgres 16: profile trigger, reserved usernames, role-escalation denial, direct-insert denial, payment_accounts unreadable, state machine, idempotent counters, refund maths, idempotency and webhook uniqueness, rate limiter, earnings authorisation, RLS visibility for supporter and anon.
- E2E: security headers and per-request nonce, route protection, cross-origin rejection, POST-only sign-out, redirect sanitisation, axe WCAG 2.2 AA.

## Before production launch

1. Run the whole flow on staging with Razorpay **test** keys, including webhook retries (disable the endpoint, pay, re-enable).
2. Run `npm audit` and fix highs. Enable GitHub secret scanning and push protection.
3. Complete the operator checklist in SECURITY.md.
4. Run the load-test plan (docs/LOAD_TESTING.md) on staging.
5. Get an independent review of the auth and payment code paths if possible.
