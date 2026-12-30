# 🟨 Buy Me a Tofu

> **Archived.** This project is finished and no longer developed or updated for security. The code stays here to read and reuse. It was never launched. My current work is at [abhinav-tarkar.github.io](https://abhinav-tarkar.github.io/).

**A little tofu, a lot of support!**

Buy Me a Tofu is a free, open-source, India-first way for creators, developers, artists, students and writers to receive support from anyone in the world. Supporters can pay with UPI (Google Pay, PhonePe, Paytm and others), cards or netbanking without making an account.

- **No platform fee.** Money goes straight to each creator's own Razorpay account or UPI ID. The platform never holds funds.
- **Verified payments.** A payment is marked successful only after the server checks the gateway's signature **and** re-fetches the payment from the gateway API. Signed webhooks then finish the job.
- **English today, 17 more languages in progress.** Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Urdu, Spanish, French, German, Portuguese, Arabic, Chinese and Japanese have the main strings (69 of 367, about 19%). Each is switched on only when it is complete, so nobody meets a half-English payment page.
- **Light, dark and system themes.** The saved theme is applied before the page paints, so there's no flash of the wrong theme. Both themes meet WCAG 2.2 AA contrast.
- **Cheap to run.** It can start on free tiers (Supabase plus a free Node/edge host) and scale up on the same code.

> **Status:** all features are implemented and tested (see [Testing](#testing)). Payments and auth only work once you plug in your own Supabase project and creators connect their own Razorpay accounts. Nothing is "live" until you configure it.

---

## Features

| Area | What's included |
| --- | --- |
| Creator profiles | Unique `/{username}` URL, avatar + cover (resized in the browser), bio, description, up to 8 links, suggested and quick amounts, thank-you message, accent colour, share link + QR |
| Contributions | One-time support with no account needed, preset or custom amounts, name or anonymous, message, unguessable `TOFU-XXXX-XXXX-XXXX` reference, printable receipt, thank-you page |
| Payments | **Razorpay** (UPI intent/QR, GPay, PhonePe, Paytm, cards, netbanking) with server-side signature + API verification and signed webhooks. **Direct UPI** (QR + deep link, confirmed manually by the creator). Pluggable provider interface for adding other gateways |
| Payment safety | Idempotency keys, webhook replay protection, a database-enforced state machine (`pending → successful/failed → refunded`), amount/currency matching, no client-trusted success |
| Auth | Email + password with verification, login/logout, forgot/reset password, optional Google sign-in, roles (supporter / creator / admin), suspension |
| Creator dashboard | Totals, supporters, this month, 12-month chart (SVG, no chart library), recent and full history with filters and pagination, CSV export, profile editor, payment setup, confirm direct-UPI payments |
| Admin dashboard | Platform stats, system health, user search + suspend/unsuspend (revokes sessions), contribution monitoring incl. refunds, abuse reports, audit log |
| i18n | `next-intl`, browser-locale detection, saved manual choice and RTL support. A language is offered only when fully translated, and a test enforces it. Optional translation of bios/messages that never overwrites the original |
| Accessibility | Semantic HTML, skip link, labelled forms, live regions, keyboard-friendly disclosure menus, `prefers-reduced-motion`, axe checks in CI |
| Security | Strict nonce-based CSP, HSTS, frame/sniff protections, RLS on every table, column-level privileges, AES-256-GCM for gateway secrets, DB-backed rate limiting, CSRF origin checks, audit logs, CodeQL + npm audit + Dependabot |

## Tech stack

Next.js 16 (App Router), TypeScript, Tailwind CSS v4, shadcn-style components, Lucide icons · Supabase (Postgres, Auth, Storage) · Razorpay · next-intl · Vitest, Playwright, axe, k6 · GitHub Actions.

## Quick start (local development)

You need Node.js 20.9+ and a free [Supabase](https://supabase.com) project.

```bash
git clone https://github.com/abhinav-tarkar/buy-me-a-tofu.git
cd buy-me-a-tofu
npm install
cp .env.example .env.local        # then fill it in (see below)
```

1. **Database.** In the Supabase dashboard, open *SQL Editor*, paste `supabase/migrations/20261206000000_init.sql` and run it. Or, with the Supabase CLI, run `supabase link` then `supabase db push`.
2. **Env vars.** Copy the project URL, anon key and service-role key into `.env.local`. Generate the two secrets:
   ```bash
   openssl rand -base64 32   # ENCRYPTION_KEY
   openssl rand -hex 32      # IP_HASH_SALT
   ```
3. **Auth URLs.** In *Authentication → URL Configuration*, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/confirm` to the redirect URLs.
4. Run `npm run dev` and open http://localhost:3000.
5. **Make yourself admin.** Sign up, then run this in the SQL editor:
   ```sql
   update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
   ```
6. **Test payments.** Create a creator page, then in *Dashboard → Payments* enter Razorpay **test** keys, or a UPI ID.

Full guides: [Deployment](docs/DEPLOYMENT.md) · [Self-hosting](docs/SELF_HOSTING.md) · [Payments](docs/PAYMENTS.md).

## Testing

```bash
npm run check              # lint + typecheck + unit tests
npm run test:e2e           # Playwright (needs `npm run build` first)
DATABASE_URL=postgres://… npm run test:sql   # migrations + RLS tests on a throwaway Postgres
```

What's covered and what still needs a manual run against real services: [docs/TESTING.md](docs/TESTING.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md): components, payment flow, caching, observability
- [API](docs/API.md): HTTP endpoints
- [Payments](docs/PAYMENTS.md): Razorpay and direct UPI setup, fees, verification model
- [Deployment](docs/DEPLOYMENT.md) and [Self-hosting](docs/SELF_HOSTING.md), including Docker Compose and free database backups
- [Security threat model](docs/THREAT_MODEL.md) and [SECURITY.md](SECURITY.md)
- [Load-testing plan](docs/LOAD_TESTING.md)
- [Translations](docs/I18N.md)
- [Contributing](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md)

## Project layout

```
src/
  app/                 routes (pages, server actions, API route handlers)
    [username]/        public creator page
    api/               contributions, webhooks, export, translate, health
    dashboard/ admin/  protected areas
  components/          UI (ui/ = shadcn-style primitives)
  i18n/                locale config + request config
  lib/                 auth, env, payments/, security/, data/, validation
  messages/            translation dictionaries (en.json is the source)
  proxy.ts             CSP nonce, session refresh, route gate
supabase/migrations/   schema, RLS, functions, storage, cron
supabase/tests/        SQL tests (run on plain Postgres)
tests/                 unit/ (Vitest) and e2e/ (Playwright)
load-tests/            k6 scripts
```

## Support the project

It is free, with no paid plan. If it helps you, star the repository, report a problem or tell someone who could use it.

## License

[MIT](LICENSE). Free to use, modify and self-host. Contributions welcome!
