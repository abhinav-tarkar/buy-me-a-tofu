# Self-hosting

You can run a fully independent instance, for your community, college or organisation.

## Minimal (one small server)

- 1 vCPU / 1 GB RAM VM (any provider, or a free-tier cloud VM)
- Docker
- A Supabase project (hosted free tier, or self-hosted Supabase via its official Docker setup)
- Cloudflare free plan in front (optional but recommended)

```bash
git clone https://github.com/abhinav-tarkar/buy-me-a-tofu.git && cd buy-me-a-tofu
cp .env.example .env.production   # fill in
docker compose --env-file .env.production up -d --build
```

Terminate TLS with Caddy, nginx or Cloudflare Tunnel. Example `Caddyfile`:

```
tofu.example.org {
  reverse_proxy 127.0.0.1:3000
}
```

**Client IPs:** the rate limiter trusts `cf-connecting-ip`, then `x-real-ip`, then the first `x-forwarded-for` hop. Make sure your proxy **overwrites** these headers, rather than passing through client-supplied values. Otherwise rate limits can be bypassed.

## Everything on one computer

The [Supabase CLI](https://supabase.com/docs/guides/local-development) runs the database, sign-in and storage in Docker, free and offline. It suits development and trying the app, not a public site.

```bash
npx supabase init     # once; keep the existing migrations folder
npx supabase start    # applies supabase/migrations and prints the address and keys
```

Put the printed keys in `.env.production`, with `NEXT_PUBLIC_SUPABASE_URL=http://host.docker.internal:54321` so that both your browser and the container can reach it. On Linux, first add `127.0.0.1 host.docker.internal` to `/etc/hosts`. Or skip Docker for the app and use `npm run dev` with `http://127.0.0.1:54321`.

## Backups

Supabase's free plan has no automatic backups, so export the data yourself:

```bash
DATABASE_URL='postgresql://…' scripts/backup-db.sh     # saves to ~/tofu-backups, keeps 30 days
```

Run it every night from `cron` on a computer you control, with the address kept in a file only you can read:

```
15 2 * * * . $HOME/.tofu-backup.env && /path/to/buy-me-a-tofu/scripts/backup-db.sh
```

`~/.tofu-backup.env` holds `export DATABASE_URL='…'`. To restore into an empty database: `pg_restore --no-owner -d "$DATABASE_URL" file.dump`. Practise once before you need it. Uploaded profile pictures are in Supabase Storage and are not part of this export. Keep `ENCRYPTION_KEY` safe too: without it, saved Razorpay secrets can't be read.

Don't automate this with GitHub Actions. Files saved by a workflow on a public repository can be downloaded by others.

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
docker compose --env-file .env.production up -d --build
```

Always back up the database before applying migrations.

## Customising

- **Branding:** `src/components/logo.tsx`, `src/app/icon.svg`, colours in `src/app/globals.css`.
- **Text:** `src/messages/*.json`.
- **Legal pages:** `src/app/privacy`, `src/app/terms`. Review them for your jurisdiction.
