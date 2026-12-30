# Security Policy

Buy Me a Tofu handles authentication and payment records, so we take security seriously. **No software is completely secure.** This document explains how to report problems and what protections exist. The full analysis is in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Reporting a vulnerability

Please **do not open a public issue.** Report privately through **GitHub → Security → Report a vulnerability** (Security Advisories) on this repository.

Please include steps to reproduce, the impact, and affected versions or commits. We aim to acknowledge within **3 working days** and to agree a fix and disclosure timeline with you. We're happy to credit you.

Please test only against your own local or self-hosted instance. Don't access other people's data, run denial-of-service tests, or social-engineer anyone.

## Supported versions

Security fixes go to the latest release on the `main` branch. Self-hosters should update regularly. Dependabot, CodeQL and a full-history secret scan run on this repository.

## Security design summary

- **Payments:** never trusted from the browser. Checkout signatures are verified with HMAC-SHA256 and the payment is re-fetched from the gateway API. Webhooks are verified over the raw body, de-duplicated by event id, and applied through a database-enforced state machine. Idempotency keys prevent duplicate orders.
- **No sensitive payment data:** UPI PINs, OTPs and card data are never seen or stored. They are entered in the gateway or UPI app.
- **Secrets:** creators' gateway secrets are encrypted at rest with AES-256-GCM (`ENCRYPTION_KEY`). The service-role key is server-only (`server-only` import guard).
- **Database:** Row Level Security on every table, column-level update privileges, `SECURITY DEFINER` functions with fixed `search_path`.
- **Web:** strict nonce-based CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, a restrictive Permissions-Policy, Origin checks on cookie-authenticated JSON endpoints, POST-only sign-out, open-redirect protection.
- **Auth:** Supabase Auth (bcrypt password hashing), email verification, per-IP and per-account rate limits, generic error messages to prevent account enumeration, suspension bans the account in Supabase Auth.
- **Input:** every request body has a schema that refuses unexpected fields, and a size limit applied while reading. Admin actions check the role in the database on each call, are rate-limited, and are audited only when something changed.
- **Abuse:** database-backed rate limiting with a per-server fallback if the database is down, abuse reports, admin suspension, append-only audit log.
- **Supply chain:** `npm audit` and Gitleaks in CI, CodeQL, Dependabot. Commit your lockfile.

## Operator checklist before going live

- [ ] HTTPS only. Set `NEXT_PUBLIC_SITE_URL` to the `https://` URL.
- [ ] Strong unique `ENCRYPTION_KEY` and `IP_HASH_SALT`, stored only in your host's secret manager.
- [ ] Supabase: email confirmation ON, minimum password length ≥ 10, leaked-password protection ON if your plan offers it, custom SMTP configured (a free Gmail or Zoho app password works).
- [ ] Supabase: redirect URLs restricted to your domain. Service-role key never exposed.
- [ ] At least one admin set via SQL. Admin accounts use strong passwords.
- [ ] Backups running (`scripts/backup-db.sh` on the free plan) and a restore tested.
- [ ] `RATE_LIMIT_MULTIPLIER` **not** set in production.
- [ ] Read and act on the residual risks in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).
- [ ] Legal review of the Terms and Privacy pages for your jurisdiction.
