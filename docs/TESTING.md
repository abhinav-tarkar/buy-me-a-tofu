# Testing

## Automated

| Suite | Command | What it covers |
| --- | --- | --- |
| Lint + types | `npm run lint && npm run typecheck` | ESLint (Next.js + React hooks rules), strict TypeScript |
| Unit (Vitest) | `npm run test:unit` | Payment signature and webhook verification, state machine, Razorpay client (retries, auth), API route behaviour (CSRF, validation, rate limits, error mapping), crypto, validation, i18n files, utilities |
| Database (Postgres 16) | `DATABASE_URL=… npm run test:sql` | Migration applies cleanly; triggers, RLS, column privileges, state machine, counters, idempotency, webhook replay, rate limiter, function authorisation |
| E2E (Playwright) | `npm run build && npm run test:e2e` | Desktop + mobile viewports: homepage, responsiveness, theme switching and persistence, no-flash system theme, language detection and switching (incl. RTL), route protection, CSRF, sign-out method, open redirect, form validation, 404s, security headers + nonce rotation, **axe WCAG 2.2 AA in light and dark** |
| Load (k6) | see [LOAD_TESTING.md](LOAD_TESTING.md) | Browse and contribution scenarios at 1k/5k/10k/100k |
| Security scanning | CI | `npm audit`, CodeQL (security-extended), Dependabot |

Results from the initial build (6 Dec 2026):

- 105 unit tests passing (122 after the December 2026 hardening)
- all SQL tests passing on Postgres 16
- 64 E2E tests passing (Chrome, desktop + Pixel 7 profile)
- 0 axe violations on the tested pages in both themes

E2E ran against placeholder services, so database-backed pages (explore, creator pages) were exercised for rendering and errors only.

## Manual checklist (needs real Supabase + Razorpay test keys)

These flows depend on live external services and **have not been run end-to-end yet**. Run them on staging before launch:

- [ ] Sign up → verification email → `/auth/callback` → onboarding → username saved
- [ ] Login / logout / wrong password message / lockout after repeated failures
- [ ] Forgot password → email → reset → login with the new password
- [ ] Google sign-in (if enabled)
- [ ] Profile edit: avatar and cover upload (JPG/PNG/WebP, large image resized), links, amounts, accent → public page updates within 60 s
- [ ] Payments → Razorpay test keys saved + verified; wrong secret rejected
- [ ] Support as anonymous visitor via UPI (test) → receipt shows *Successful* → totals and supporter count update
- [ ] Close the checkout without paying → "cancelled" message; retry reuses the same order
- [ ] Failed test payment → receipt *Failed*
- [ ] Webhook: disable the endpoint, pay, re-enable → Razorpay retry marks it successful exactly once
- [ ] Refund from the Razorpay dashboard → status *Refunded*, totals decrease
- [ ] Direct UPI: QR scans in GPay/PhonePe/Paytm with the amount prefilled; "I've paid" + UTR → creator confirms → *Successful*; "Not received" → *Failed*
- [ ] CSV export opens correctly in Excel and Google Sheets (Hindi/Tamil names intact)
- [ ] Admin: suspend a creator → page 404s, their sessions end; unsuspend restores
- [ ] Abuse report appears in admin; resolve/dismiss audited
- [ ] Database outage (pause the project): pages show friendly errors, `/api/health` returns 503, recovery is automatic
- [ ] Screen reader pass (NVDA/VoiceOver) on the support form and receipt
- [ ] Real devices: low-end Android on 3G, iPhone Safari, tablet
