-- =============================================================================
-- Buy Me a Tofu — initial schema
-- Target: Supabase Postgres 15+. Every table has Row Level Security enabled.
-- Money is stored as integer paise.
-- =============================================================================

create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
create type public.user_role as enum ('supporter', 'creator', 'admin');
create type public.contribution_status as enum ('pending', 'successful', 'failed', 'refunded');
create type public.payment_mode as enum ('razorpay', 'upi_direct');
create type public.verification_method as enum ('gateway', 'creator_confirmed');
create type public.report_status as enum ('open', 'resolved', 'dismissed');

-- -----------------------------------------------------------------------------
-- Profiles (one per auth user)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username citext unique
    check (username ~ '^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio text not null default '' check (char_length(bio) <= 160),
  description text not null default '' check (char_length(description) <= 2000),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 500),
  cover_url text check (cover_url is null or char_length(cover_url) <= 500),
  links jsonb not null default '[]'::jsonb
    check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 8),
  suggested_amount_paise integer not null default 5000
    check (suggested_amount_paise between 1000 and 10000000),
  preset_amounts_paise integer[] not null default '{2000,5000,10000}'
    check (array_length(preset_amounts_paise, 1) between 1 and 4),
  thank_you_message text not null default '' check (char_length(thank_you_message) <= 280),
  accent text not null default 'amber' check (accent in ('amber', 'green', 'rose', 'blue', 'violet')),
  role public.user_role not null default 'supporter',
  is_suspended boolean not null default false,
  suspended_reason text,
  payment_mode public.payment_mode,
  -- Denormalised counters maintained by trigger for fast profile reads.
  total_received_paise bigint not null default 0,
  supporter_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_public_listing_idx
  on public.profiles (supporter_count desc, created_at desc)
  where role = 'creator' and is_suspended = false and username is not null;
create index profiles_display_name_trgm_idx on public.profiles using gin (display_name gin_trgm_ops);
create index profiles_username_trgm_idx on public.profiles using gin ((username::text) gin_trgm_ops);

-- Reserved usernames that would collide with app routes.
create table public.reserved_usernames (username citext primary key);
insert into public.reserved_usernames (username) values
  ('admin'), ('api'), ('auth'), ('dashboard'), ('explore'), ('login'), ('logout'), ('signup'),
  ('onboarding'), ('privacy'), ('terms'), ('receipt'), ('settings'), ('support'), ('help'),
  ('about'), ('contact'), ('static'), ('_next'), ('forgot-password'), ('reset-password'),
  ('report'), ('tofu'), ('buymeatofu'), ('root'), ('system'), ('null'), ('undefined'),
  ('robots.txt'), ('sitemap.xml'), ('favicon.ico'), ('icon.svg');

-- -----------------------------------------------------------------------------
-- Payment accounts: per-creator gateway credentials (encrypted by the app with
-- AES-256-GCM before insert). No RLS policies => only the service role can read.
-- -----------------------------------------------------------------------------
create table public.payment_accounts (
  creator_id uuid primary key references public.profiles (id) on delete cascade,
  razorpay_key_id text check (razorpay_key_id is null or razorpay_key_id ~ '^rzp_(test|live)_[A-Za-z0-9]{8,32}$'),
  razorpay_key_secret_enc text,
  razorpay_webhook_secret_enc text,
  razorpay_verified_at timestamptz,
  upi_vpa text check (upi_vpa is null or upi_vpa ~ '^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$'),
  upi_payee_name text check (upi_payee_name is null or char_length(upi_payee_name) <= 60),
  webhook_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Contributions
-- -----------------------------------------------------------------------------
create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique check (reference ~ '^TOFU-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$'),
  creator_id uuid not null references public.profiles (id) on delete restrict,
  supporter_user_id uuid references public.profiles (id) on delete set null,
  supporter_name text not null default '' check (char_length(supporter_name) <= 60),
  message text not null default '' check (char_length(message) <= 500),
  is_anonymous boolean not null default false,
  amount_paise integer not null check (amount_paise between 1000 and 10000000),
  currency text not null default 'INR' check (currency = 'INR'),
  status public.contribution_status not null default 'pending',
  mode public.payment_mode not null,
  verification public.verification_method,
  provider text,
  provider_order_id text unique,
  provider_payment_id text unique,
  upi_utr text check (upi_utr is null or upi_utr ~ '^[A-Za-z0-9]{6,35}$'),
  supporter_claimed_at timestamptz,
  idempotency_key uuid not null unique,
  failure_reason text check (failure_reason is null or char_length(failure_reason) <= 200),
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz
);

create index contributions_creator_created_idx on public.contributions (creator_id, created_at desc);
create index contributions_creator_status_idx on public.contributions (creator_id, status, created_at desc);
create index contributions_supporter_idx on public.contributions (supporter_user_id, created_at desc)
  where supporter_user_id is not null;
create index contributions_status_created_idx on public.contributions (status, created_at desc);
create index contributions_pending_age_idx on public.contributions (created_at) where status = 'pending';

-- -----------------------------------------------------------------------------
-- Webhook event log: primary key on provider event id gives replay protection.
-- -----------------------------------------------------------------------------
create table public.webhook_events (
  provider text not null,
  event_id text not null,
  event_type text not null,
  creator_id uuid references public.profiles (id) on delete cascade,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);
create index webhook_events_received_idx on public.webhook_events (received_at);

-- -----------------------------------------------------------------------------
-- Audit log (append-only)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(action) <= 80),
  target_type text check (char_length(target_type) <= 40),
  target_id text check (char_length(target_id) <= 100),
  metadata jsonb not null default '{}'::jsonb,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Abuse reports
-- -----------------------------------------------------------------------------
create table public.abuse_reports (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  reporter_user_id uuid references public.profiles (id) on delete set null,
  reason text not null check (reason in ('spam', 'scam', 'impersonation', 'hate', 'sexual', 'illegal', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  status public.report_status not null default 'open',
  ip_hash text,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index abuse_reports_status_idx on public.abuse_reports (status, created_at desc);

-- -----------------------------------------------------------------------------
-- Fixed-window rate limiting shared by all stateless app instances.
-- -----------------------------------------------------------------------------
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);
create index rate_limits_window_idx on public.rate_limits (window_start);

-- =============================================================================
-- Functions & triggers
-- =============================================================================

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger contributions_updated_at before update on public.contributions
  for each row execute function public.set_updated_at();
create trigger payment_accounts_updated_at before update on public.payment_accounts
  for each row execute function public.set_updated_at();

-- Is the current user an administrator? SECURITY DEFINER avoids RLS recursion.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_suspended = false
  );
$$;

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', ''), 60)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for users that signed up before this migration ran.
insert into public.profiles (id, display_name)
select u.id, left(coalesce(u.raw_user_meta_data ->> 'display_name', u.raw_user_meta_data ->> 'full_name', ''), 60)
  from auth.users u
on conflict (id) do nothing;

-- Claim a username and become a creator. Validates reservation + format.
create or replace function public.become_creator(p_username text, p_display_name text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from public.reserved_usernames where username = p_username::citext) then
    raise exception 'username reserved' using errcode = '23505';
  end if;
  update public.profiles
     set username = lower(p_username),
         display_name = left(coalesce(nullif(trim(p_display_name), ''), display_name), 60),
         role = case when role = 'admin' then role else 'creator' end
   where id = v_uid and is_suspended = false and username is null;
  if not found then
    raise exception 'profile not eligible' using errcode = '42501';
  end if;
end;
$$;

-- Enforce the contribution state machine and keep creator totals in sync.
--   pending    -> successful | failed
--   failed     -> successful            (late capture reported by webhook)
--   successful -> refunded
create or replace function public.contribution_status_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'contributions must start as pending';
    end if;
    return new;
  end if;

  if new.amount_paise <> old.amount_paise or new.creator_id <> old.creator_id
     or new.reference <> old.reference or new.idempotency_key <> old.idempotency_key then
    raise exception 'immutable contribution fields cannot change';
  end if;

  if new.status = old.status then
    return new;
  end if;

  if not (
    (old.status = 'pending' and new.status in ('successful', 'failed')) or
    (old.status = 'failed' and new.status = 'successful') or
    (old.status = 'successful' and new.status = 'refunded')
  ) then
    raise exception 'invalid status transition % -> %', old.status, new.status;
  end if;

  if new.status = 'successful' then
    new.paid_at := coalesce(new.paid_at, now());
    update public.profiles
       set total_received_paise = total_received_paise + new.amount_paise,
           supporter_count = supporter_count + 1
     where id = new.creator_id;
  elsif new.status = 'refunded' then
    new.refunded_at := coalesce(new.refunded_at, now());
    update public.profiles
       set total_received_paise = greatest(total_received_paise - new.amount_paise, 0),
           supporter_count = greatest(supporter_count - 1, 0)
     where id = new.creator_id;
  end if;
  return new;
end;
$$;

create trigger contributions_status_guard
  before insert or update on public.contributions
  for each row execute function public.contribution_status_guard();

-- Rate limiter: returns true when the request is allowed.
create or replace function public.check_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limits as rl (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = rl.count + 1
  returning count into v_count;
  return v_count <= p_limit;
end;
$$;

-- Monthly earnings for the creator dashboard chart (last N months, zero-filled).
create or replace function public.creator_monthly_earnings(p_creator uuid, p_months integer default 12)
returns table (month date, total_paise bigint, contributions bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is distinct from p_creator and not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with months as (
    select (date_trunc('month', now()) - (interval '1 month' * g))::date as month
    from generate_series(0, least(greatest(p_months, 1), 36) - 1) as g
  )
  select m.month,
         coalesce(sum(c.amount_paise), 0)::bigint,
         count(c.id)::bigint
    from months m
    left join public.contributions c
      on c.creator_id = p_creator
     and c.status = 'successful'
     and date_trunc('month', c.paid_at)::date = m.month
   group by m.month
   order by m.month;
end;
$$;

-- Platform analytics for admins (aggregates only, no personal data).
create or replace function public.platform_stats()
returns table (
  total_users bigint, total_creators bigint, suspended_users bigint,
  successful_count bigint, successful_paise bigint,
  pending_count bigint, failed_count bigint, refunded_count bigint,
  open_reports bigint, contributions_last_24h bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select
    (select count(*) from public.profiles),
    (select count(*) from public.profiles where role = 'creator'),
    (select count(*) from public.profiles where is_suspended),
    (select count(*) from public.contributions where status = 'successful'),
    (select coalesce(sum(amount_paise), 0)::bigint from public.contributions where status = 'successful'),
    (select count(*) from public.contributions where status = 'pending'),
    (select count(*) from public.contributions where status = 'failed'),
    (select count(*) from public.contributions where status = 'refunded'),
    (select count(*) from public.abuse_reports where status = 'open'),
    (select count(*) from public.contributions where created_at > now() - interval '24 hours');
end;
$$;

-- Housekeeping executed by pg_cron (see bottom of file).
create or replace function public.run_housekeeping() returns void
language plpgsql security definer set search_path = public as $$
begin
  -- Gateway orders that never completed become failed after 24h.
  update public.contributions
     set status = 'failed', failure_reason = 'expired'
   where status = 'pending' and mode = 'razorpay' and created_at < now() - interval '24 hours';
  -- Unclaimed direct-UPI intents (supporter never pressed "I've paid") after 24h.
  update public.contributions
     set status = 'failed', failure_reason = 'not_claimed'
   where status = 'pending' and mode = 'upi_direct' and supporter_claimed_at is null
     and created_at < now() - interval '24 hours';
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.webhook_events where received_at < now() - interval '90 days';
end;
$$;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.reserved_usernames enable row level security;
alter table public.payment_accounts enable row level security;
alter table public.contributions enable row level security;
alter table public.webhook_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.abuse_reports enable row level security;
alter table public.rate_limits enable row level security;

-- Profiles: public creator pages are readable by anyone; users read their own row.
create policy "public creator profiles are readable" on public.profiles
  for select to anon, authenticated
  using (role in ('creator', 'admin') and username is not null and is_suspended = false);
create policy "users read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "admins read all profiles" on public.profiles
  for select to authenticated using (public.is_admin());
create policy "users update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Column-level privileges: users can only change presentation fields.
-- role, is_suspended, totals, username and payment_mode are server/admin controlled.
revoke update on public.profiles from anon, authenticated;
grant update (display_name, bio, description, avatar_url, cover_url, links,
              suggested_amount_paise, preset_amounts_paise, thank_you_message, accent)
  on public.profiles to authenticated;
revoke insert, delete on public.profiles from anon, authenticated;

create policy "reserved usernames readable" on public.reserved_usernames
  for select to anon, authenticated using (true);

-- Contributions: creators see theirs, supporters see their own, admins see all.
-- All writes go through the server (service role) after validation.
create policy "creators read own contributions" on public.contributions
  for select to authenticated using (creator_id = auth.uid());
create policy "supporters read own contributions" on public.contributions
  for select to authenticated using (supporter_user_id = auth.uid());
create policy "admins read all contributions" on public.contributions
  for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.contributions from anon, authenticated;

create policy "admins read audit logs" on public.audit_logs
  for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.audit_logs from anon, authenticated;

create policy "admins read reports" on public.abuse_reports
  for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.abuse_reports from anon, authenticated;

-- payment_accounts, webhook_events, rate_limits: no policies (service role only).
revoke all on public.payment_accounts, public.webhook_events, public.rate_limits from anon, authenticated;

-- Function execution privileges.
revoke execute on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.run_housekeeping() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.become_creator(text, text) from public, anon;
grant execute on function public.become_creator(text, text) to authenticated;
revoke execute on function public.creator_monthly_earnings(uuid, integer) from public, anon;
grant execute on function public.creator_monthly_earnings(uuid, integer) to authenticated;
revoke execute on function public.platform_stats() from public, anon;
grant execute on function public.platform_stats() to authenticated;

-- =============================================================================
-- Storage: public bucket for avatars and covers. Users may only write inside a
-- folder named after their own user id. Type and size limits enforced here too.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-media', 'profile-media', true, 4194304, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "profile media is publicly readable" on storage.objects
  for select to anon, authenticated using (bucket_id = 'profile-media');
create policy "users upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users update own media" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users delete own media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- =============================================================================
-- Background jobs (pg_cron is available on Supabase; skipped silently elsewhere)
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('tofu-housekeeping', '*/15 * * * *', 'select public.run_housekeeping()');
  else
    raise notice 'pg_cron not available: schedule public.run_housekeeping() externally';
  end if;
end;
$$;
