# Load-testing plan

> **Status: plan and scripts only. These tests have not been run yet**, because they need a deployed staging environment, which doesn't exist at the time of writing. Do not claim any capacity figure until you have run them on your own infrastructure. Record results in the table at the end.

## Scenarios

| Script | What it does | Tool |
| --- | --- | --- |
| `load-tests/browse.js` | Anonymous visitors: home → explore → creator page, with think time | k6 `ramping-vus` |
| `load-tests/contribute.js` | Contribution creation at a fixed arrival rate, plus a duplicate submit to verify idempotency | k6 `constant-arrival-rate` |

Targets (peak concurrent virtual users for `browse.js`): `TARGET=1k`, `5k`, `10k`, `100k`.

Pass criteria:

- error rate < 1%
- p95 < 800 ms
- p99 < 2 s
- creator page time-to-first-byte p95 < 500 ms

```bash
k6 run -e BASE_URL=https://staging.example.com -e TARGET=1k -e CREATORS=demo1,demo2 load-tests/browse.js
k6 run -e BASE_URL=https://staging.example.com -e CREATOR=demo1 -e RATE=20 load-tests/contribute.js
```

### Rules

- **Staging only**, with Razorpay **test** keys. Never load-test production or a real gateway account.
- From a single load generator, rate limits will (correctly) trip. On staging only, set `RATE_LIMIT_MULTIPLIER=1000`, or use distributed load generators.
- Razorpay limits API request rates even in test mode. For more than a few dozen orders/s, point a staging creator at a **mock gateway**: a small HTTP server that returns `{id:"order_…", amount, currency}` for `POST /v1/orders`, by changing the `API` constant in `src/lib/payments/razorpay.ts` **on a staging-only branch**. No mock switch ships in the main code, so production can never be pointed at a fake gateway by mistake.
- Seed staging with realistic data (e.g. 100k profiles, 1M contributions) so index behaviour is representative.

## Expected bottlenecks (by design review)

1. **Server-side rendering CPU.** Every HTML response is dynamic because of the per-request CSP nonce. Mitigations: data caching (60 s), lean components, horizontal scaling. Measure CPU ms per request first.
2. **Database connections.** Many app instances × pooled connections. Use Supabase's transaction-mode pooler, and watch `max_connections` and PostgREST worker saturation.
3. **Rate-limit table writes.** One upsert per protected API call. Fine up to hundreds of writes/s; beyond that, move rate limiting to the edge (Cloudflare rate-limiting rules, or Redis/Upstash).
4. **Cache locality.** `unstable_cache` is per instance on self-hosted Node. With N instances, a popular profile costs up to N queries per minute. Use a shared cache handler at high instance counts.
5. **Gateway API latency.** Order creation calls Razorpay synchronously (10 s timeout, one retry). This is checkout-bound, not browse-bound.
6. **Webhook bursts.** Each webhook is one signature check plus 3–4 small queries. Razorpay retries on 5xx, so make sure the endpoint scales with the app.

## Infrastructure per target (starting estimates to validate)

| Target (concurrent browsing users) | Approx. req/s* | App tier | Database | Edge |
| --- | --- | --- | --- | --- |
| 1,000 | ~150–300 | 1–2 small instances (1 vCPU/1 GB) or Workers | Supabase Free/Pro, pooler on | Cloudflare free CDN for static assets |
| 5,000 | ~750–1,500 | 3–6 instances or Workers Paid | Supabase Pro, small compute add-on; check slow queries | Cloudflare + rate-limiting rules |
| 10,000 | ~1.5k–3k | 6–12 instances with autoscaling | Supabase Pro, medium compute; read replica for public reads | Cloudflare; consider shared Next cache (Redis) |
| 100,000 (target capacity test) | ~15k–30k | Autoscaled fleet (dozens of instances) or Workers at scale; shared cache required | Large compute + read replicas; move rate limits off Postgres; partition `contributions` by month if writes are high | Cloudflare Pro or higher with WAF and edge rate limiting; consider short-TTL edge caching of public pages without per-request nonces (hash-based CSP) |

\* Assumes ~1 page request every 3–7 s per active user, from the scripts' think times. Your real traffic mix will differ.

**Free tiers will not carry the 100k target.** The code is built to scale horizontally: stateless app, Postgres-backed shared state, indexed queries, server-side pagination and caching. The infrastructure and costs above are what has to change, and they must be validated by running this plan.

## Results log

| Date | Commit | Target | Infra | p95 | p99 | Errors | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| _not yet run_ | | | | | | | |
