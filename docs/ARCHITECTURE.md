# Architecture

## Overview

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| P[proxy.ts<br/>CSP nonce · session refresh · route gate]
  P --> N[Next.js app<br/>Server Components · Server Actions · Route Handlers]
  N -->|anon key + user JWT, RLS| SB[(Supabase Postgres)]
  N -->|service role, after authz checks| SB
  N --> AUTH[Supabase Auth]
  B -->|direct upload, own folder only| ST[Supabase Storage]
  N -->|Orders / Payments API| RZ[Razorpay]
  RZ -->|signed webhooks| N
  B -->|Checkout.js iframe| RZ
  CRON[pg_cron] --> SB
```

The app is **stateless**: no in-process sessions or queues. Any number of instances can run behind a load balancer. All shared state lives in Postgres (rate limits, idempotency, webhook de-duplication) or in Supabase Auth.

## Key modules

| Path | Responsibility |
| --- | --- |
| `src/proxy.ts` | Per-request CSP nonce, Supabase session refresh, redirect signed-out users away from `/dashboard`, `/admin`, `/onboarding` |
| `src/lib/auth.ts` | `getSessionUser` (JWT verified via `getClaims`), `requireUser/Creator/Admin`. Authorization is re-checked in every page, action and handler |
| `src/lib/supabase/*` | `server.ts` (user-scoped, RLS), `admin.ts` (service role, `server-only`), `client.ts` (browser, storage uploads only) |
| `src/lib/payments/` | `types.ts` (provider interface), `razorpay.ts` (fetch-based client, retries), `state.ts` (pure transition rules), `service.ts` (orchestration), `registry.ts` |
| `src/lib/security/` | Web-Crypto AES-GCM/HMAC, constant-time compare, origin checks, IP hashing, rate limiter, CSV escaping |
| `src/lib/data/public.ts` | Cached public reads (profiles, recent supporters, explore) |
| `src/i18n/` | Locale list, RTL set, Accept-Language negotiation, message loading with English fallback |
| `supabase/migrations/` | Schema, indexes, RLS, column grants, functions, triggers, storage policies, cron |

## Payment flow (Razorpay)

```mermaid
sequenceDiagram
  participant S as Supporter browser
  participant A as App server
  participant DB as Postgres
  participant R as Razorpay
  S->>A: POST /api/contributions {amount, idempotencyKey}
  A->>DB: insert contribution (pending, unique idempotency_key)
  A->>R: POST /v1/orders (receipt = TOFU reference) using creator's key
  A-->>S: {orderId, keyId, reference}
  S->>R: Checkout (UPI intent / QR / card)
  R-->>S: {payment_id, order_id, signature}
  S->>A: POST /api/contributions/verify
  A->>A: HMAC(order|payment, key_secret) == signature?
  A->>R: GET /v1/payments/{id} (status, amount, order)
  A->>DB: pending→successful (conditional update + DB trigger)
  R-)A: webhook payment.captured (signed)
  A->>DB: insert webhook_events(event_id) → duplicate? stop
  A->>DB: idempotent transition (no-op if already successful)
  S->>A: GET /receipt/{reference} (polls status while pending)
```

Guarantees:

- **Never trust the client.** "Success" requires a valid HMAC **and** the gateway API reporting `captured` with the same order, amount and currency.
- **Idempotent.** Duplicate submits reuse the same order (idempotency key). Duplicate or out-of-order webhooks are no-ops (`webhook_events` primary key + `decideTransition` never downgrades).
- **Database-enforced state machine.** The `contribution_status_guard` trigger rejects invalid transitions and changes to amount, creator or reference, and keeps the denormalised totals in step.
- **Funds never touch the platform.** Orders are created with the creator's own keys.

Direct UPI: the server builds a `upi://pay` intent and QR with the reference in `tr`. The supporter may submit a UTR. The contribution stays `pending` until the creator confirms in their dashboard (`verification = creator_confirmed`). It is labelled as unverified everywhere.

## Rendering and caching

Every HTML response carries a fresh CSP nonce, so pages are dynamically rendered (`cacheComponents` is off because Partial Prerendering is incompatible with nonces). To stay fast and cheap:

- Hot public data is cached with `unstable_cache` for 60 s and invalidated by tag when a payment or profile changes (`username:<u>`, `creator:<id>`, `explore`).
- Static assets are immutable and fingerprinted, so put a CDN (Cloudflare) in front.
- Images are resized and re-encoded to WebP in the browser before upload (≤400×400 avatar, ≤1500×500 cover). EXIF is stripped and no server image processing is needed.
- No chart, date or UI-kit heavy dependencies. The dashboard chart is a hand-rolled SVG.

On multi-instance self-hosting, `unstable_cache` is per instance by default. Configure a shared cache handler (see Next.js `cacheHandlers` docs) if you need cross-instance invalidation to be instant. Otherwise the 60 s TTL bounds staleness.

## Background jobs

`public.run_housekeeping()` runs every 15 minutes via `pg_cron`. It:

- expires abandoned pending orders after 24 h
- prunes rate-limit windows (>1 day)
- prunes webhook logs (>90 days)

Without `pg_cron`, call it from any scheduler.

## Security layers

See [THREAT_MODEL.md](THREAT_MODEL.md). In short: CSP + headers → proxy gate → per-route authz → zod validation → RLS + column grants → DB triggers and constraints → audit log.

## Observability

- **Logs:** `src/lib/logger.ts` writes one JSON line per event with secrets redacted. `instrumentation.ts` logs every unhandled request error with its digest. Ship stdout to your host's log drain (Cloudflare Logs, Grafana Loki, Better Stack, etc.).
- **Health:** `GET /api/health` returns DB status and latency (200 or 503) for uptime monitors. The admin dashboard shows the same, plus configuration checks.
- **Tracing (optional):** `npm i @vercel/otel @opentelemetry/api` (works on any host), then call `registerOTel({ serviceName: "buy-me-a-tofu" })` in `instrumentation.ts`'s `register()` and set `OTEL_EXPORTER_OTLP_ENDPOINT` to your collector (e.g. self-hosted SigNoz or Grafana Tempo).
- **Error tracking (optional):** Sentry's free tier or self-hosted GlitchTip via `@sentry/nextjs`. Add its ingest host to `connect-src` in `src/proxy.ts`.
- **Analytics:** none by default (privacy first). The admin dashboard has aggregate stats. If you add Umami or Plausible, self-host them and update the CSP.
