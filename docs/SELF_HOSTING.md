# Self-hosting

You can run a fully independent instance, for your community, college or organisation.

## Minimal (one small server)

- 1 vCPU / 1 GB RAM VM (any provider, or a free-tier cloud VM)
- Docker
- A Supabase project (hosted free tier, or self-hosted Supabase via its official Docker setup)
- Cloudflare free plan in front (optional but recommended)

```bash
git clone https://github.com/abhinavspambox/buy-me-a-tofu.git && cd buy-me-a-tofu
cp .env.example .env.production   # fill in
docker build -t tofu --build-arg NEXT_PUBLIC_SITE_URL=https://tofu.example.org \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=... .
docker run -d --restart unless-stopped -p 127.0.0.1:3000:3000 --env-file .env.production --name tofu tofu
```

Terminate TLS with Caddy, nginx or Cloudflare Tunnel. Example `Caddyfile`:

```
tofu.example.org {
  reverse_proxy 127.0.0.1:3000
}
```

**Client IPs:** the rate limiter trusts `cf-connecting-ip`, then `x-real-ip`, then the first `x-forwarded-for` hop. Make sure your proxy **overwrites** these headers, rather than passing through client-supplied values. Otherwise rate limits can be bypassed.

## Fully self-hosted Supabase

Supabase publishes a Docker Compose setup for Postgres, GoTrue (Auth), PostgREST, Storage and Kong. Point `NEXT_PUBLIC_SUPABASE_URL` at your Kong URL and apply the migration with `psql`. Enable the `pg_cron` extension, or run `select public.run_housekeeping();` from system cron every 15 minutes.

## Scaling out

- Run several app containers behind a load balancer. The app is stateless.
- Use Supabase's connection pooler (transaction mode) for many instances.
- For instant cache invalidation across instances, configure a shared Next.js cache handler (e.g. Redis). Otherwise the 60 s cache TTL applies.
- See [LOAD_TESTING.md](LOAD_TESTING.md) for capacity planning.

## Upgrades

```bash
git pull
npm run test:sql        # against a staging copy
supabase db push        # or psql -f new migration files in order
docker build … && docker restart tofu
```

Always back up the database before applying migrations.

## Customising

- **Branding:** `src/components/logo.tsx`, `src/app/icon.svg`, colours in `src/app/globals.css`.
- **Text:** `src/messages/*.json`.
- **Legal pages:** `src/app/privacy`, `src/app/terms`. Review them for your jurisdiction.
