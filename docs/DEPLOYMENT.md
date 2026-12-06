# Deployment

The goal is a public instance for **₹0/month** to start, using the same code all the way up. Free-tier terms change often: check each provider's current limits and acceptable-use rules before launch.

## 1. Supabase (database, auth, storage)

1. Create a project at supabase.com (the free plan works to start). Pick a region close to India (e.g. Mumbai) if available.
2. **SQL Editor:** run `supabase/migrations/20261206000000_init.sql`.
   - `pg_cron`: enable it in *Database → Extensions* **before** running the migration, or schedule `select public.run_housekeeping();` later.
3. **Auth → URL Configuration:**
   - Site URL: `https://your-site`
   - Redirect URLs: `https://your-site/auth/callback`, `https://your-site/auth/confirm`
4. **Auth → Providers → Email:** keep "Confirm email" ON. Set minimum password length to 10 and enable leaked-password protection if your plan has it.
5. **Auth → SMTP:** Supabase's built-in email sender is for testing and has a very low hourly limit. Before real users arrive, add a custom SMTP provider; several transactional email services have free tiers.
6. **Google sign-in (optional):** enable Google under *Providers*, add the Supabase callback URL in Google Cloud Console, then set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`.
7. **Keep-alive:** free projects pause after about a week of inactivity. A free uptime monitor hitting `https://your-site/api/health` every few minutes prevents that, and also gives you uptime alerts.
8. **Backups:** free plans have limited backup features. Schedule your own `pg_dump` (e.g. a GitHub Actions cron writing to private storage) until you upgrade.

## 2. Environment variables

Set everything from `.env.example` in your host's **secret** settings, not in the repo. `NEXT_PUBLIC_*` values are embedded at build time, so rebuild after changing them.

## 3. Host the app (pick one)

### Option A: Any Node.js host or Docker (simplest, most compatible)

```bash
docker build -t buy-me-a-tofu \
  --build-arg NEXT_PUBLIC_SITE_URL=https://your-site \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=... .
docker run -p 3000:3000 --env-file .env.production buy-me-a-tofu
```

This works on free or low-cost container platforms, a free-tier cloud VM, or a ₹300–500/month VPS. Put **Cloudflare (free plan)** in front for HTTPS, CDN caching of `/_next/static/*`, DDoS protection and a free domain proxy. Without Docker: `npm ci && npm run build && npm start` (Node 20.9+).

### Option B: Cloudflare Workers via OpenNext (edge, generous free requests)

The app avoids Node-only APIs in its hot paths (Web Crypto, `fetch`), so it is designed to be Workers-compatible:

```bash
npm i -D @opennextjs/cloudflare wrangler
npx opennextjs-cloudflare build
npx opennextjs-cloudflare deploy
```

Caveats to verify for your Next.js version:
- Check that the current `@opennextjs/cloudflare` release supports this Next.js version and `proxy.ts`.
- The Workers **Free** plan allows 100,000 requests/day but only **10 ms CPU per request**. Server-rendered pages can exceed that. If you see CPU-limit errors, the $5/month Workers Paid plan removes the constraint.
- Enable the `nodejs_compat` compatibility flag, and configure OpenNext's incremental cache (KV/R2) so `unstable_cache` works across isolates.

### Option C: Vercel

Easy for **development and previews**. Vercel's Hobby (free) plan is for non-commercial, personal use. A site that moves money is likely to count as commercial, so use Pro or another option for a public instance.

## 4. Domain

You don't need to buy one to start. Use your host's free subdomain (e.g. `*.workers.dev`, `*.pages.dev` or your platform's default URL). Set `NEXT_PUBLIC_SITE_URL` to it and update the Supabase URLs.

Later you can attach a custom domain. Old links can be redirected from the free subdomain.

## 5. After deploy

- [ ] `https://your-site/api/health` returns `{"status":"ok"}`.
- [ ] Sign up → confirm email → onboarding → payments (Razorpay **test** keys) → make a test payment → receipt shows *Successful* → dashboard totals update.
- [ ] Webhook delivery shows **200** in the Razorpay dashboard.
- [ ] Make yourself admin (SQL in README) and check `/admin`.
- [ ] Response headers include `Content-Security-Policy` with a nonce and `Strict-Transport-Security`.
- [ ] Go through the operator checklist in [SECURITY.md](../SECURITY.md).

## CI/CD

`.github/workflows/ci.yml` runs lint, typecheck, unit tests, SQL/RLS tests on Postgres 16, build, Playwright + axe, and `npm audit` on every push and PR. CodeQL runs weekly.

To deploy automatically, add a job that runs after `build-e2e` on `main`, using your host's CLI with a token stored in GitHub **Secrets**, e.g. `npx opennextjs-cloudflare deploy` with `CLOUDFLARE_API_TOKEN`.

Run database migrations with `supabase db push` from CI using `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` secrets. Gate it behind a manual approval environment.
