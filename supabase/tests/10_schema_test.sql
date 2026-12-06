-- Behavioural tests for the schema. Any failed assertion aborts with an error.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'creator@example.com', '{"display_name":"Asha"}'),
  ('00000000-0000-0000-0000-00000000000b', 'fan@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'other@example.com', '{}');

-- 1. Profile auto-created by trigger
do $$ begin
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 'Asha',
    'profile trigger should copy display_name';
end $$;

-- 2. become_creator as the creator
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.become_creator('asha', 'Asha Writes');
do $$ begin
  assert (select role from public.profiles where id = auth.uid()) = 'creator', 'role should be creator';
end $$;

-- 3. Reserved usernames are rejected
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  begin
    perform public.become_creator('admin', 'x');
    raise exception 'reserved username accepted';
  exception when unique_violation then null;
  end;
end $$;

-- 4. Users cannot escalate their own role (column privilege)
do $$ begin
  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    raise exception 'role escalation allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 4b. ...but can update their own presentation fields, and nobody else's
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update public.profiles set bio = 'Writer from Pune' where id = auth.uid();
do $$ begin
  assert (select bio from public.profiles where id = auth.uid()) = 'Writer from Pune', 'own bio update should work';
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
update public.profiles set bio = 'hacked' where id = '00000000-0000-0000-0000-00000000000a';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select bio from public.profiles where id = auth.uid()) = 'Writer from Pune', 'other users must not update my profile';
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';

-- 5. Users cannot write contributions directly
do $$ begin
  begin
    insert into public.contributions (reference, creator_id, amount_paise, mode, idempotency_key)
    values ('TOFU-AAAA-BBBB-CCCC', '00000000-0000-0000-0000-00000000000a', 5000, 'razorpay', gen_random_uuid());
    raise exception 'direct insert allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 6. Users cannot read payment accounts
do $$ begin
  begin
    perform * from public.payment_accounts;
    raise exception 'payment_accounts readable';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- 7. State machine + counters (as service role / owner)
insert into public.contributions (reference, creator_id, amount_paise, mode, idempotency_key, supporter_user_id)
values ('TOFU-AAAA-BBBB-CCCC', '00000000-0000-0000-0000-00000000000a', 5000, 'razorpay',
        '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-00000000000b');

update public.contributions set status = 'successful', verification = 'gateway' where reference = 'TOFU-AAAA-BBBB-CCCC';
do $$ begin
  assert (select total_received_paise from public.profiles where username = 'asha') = 5000, 'total should be 5000';
  assert (select supporter_count from public.profiles where username = 'asha') = 1, 'count should be 1';
  assert (select paid_at is not null from public.contributions where reference = 'TOFU-AAAA-BBBB-CCCC'), 'paid_at set';
end $$;

-- Idempotent repeat of the same status does not double count
update public.contributions set status = 'successful' where reference = 'TOFU-AAAA-BBBB-CCCC';
do $$ begin
  assert (select total_received_paise from public.profiles where username = 'asha') = 5000, 'no double count';
end $$;

-- Invalid transition rejected
do $$ begin
  begin
    update public.contributions set status = 'pending' where reference = 'TOFU-AAAA-BBBB-CCCC';
    raise exception 'invalid transition allowed';
  exception when raise_exception then
    if sqlerrm = 'invalid transition allowed' then raise; end if;
  end;
end $$;

-- Amount is immutable
do $$ begin
  begin
    update public.contributions set amount_paise = 1 where reference = 'TOFU-AAAA-BBBB-CCCC';
    raise exception 'amount changed';
  exception when others then
    if sqlerrm = 'amount changed' then raise; end if;
  end;
end $$;

-- Refund decrements totals
update public.contributions set status = 'refunded' where reference = 'TOFU-AAAA-BBBB-CCCC';
do $$ begin
  assert (select total_received_paise from public.profiles where username = 'asha') = 0, 'refund should decrement';
end $$;

-- Duplicate idempotency key rejected
do $$ begin
  begin
    insert into public.contributions (reference, creator_id, amount_paise, mode, idempotency_key)
    values ('TOFU-DDDD-EEEE-FFFF', '00000000-0000-0000-0000-00000000000a', 5000, 'razorpay',
            '11111111-1111-1111-1111-111111111111');
    raise exception 'duplicate idempotency key accepted';
  exception when unique_violation then null;
  end;
end $$;

-- Webhook replay protection
insert into public.webhook_events (provider, event_id, event_type) values ('razorpay', 'evt_1', 'payment.captured');
do $$ begin
  begin
    insert into public.webhook_events (provider, event_id, event_type) values ('razorpay', 'evt_1', 'payment.captured');
    raise exception 'replayed event accepted';
  exception when unique_violation then null;
  end;
end $$;

-- 8. Rate limiter
do $$
declare i int; ok boolean;
begin
  for i in 1..3 loop ok := public.check_rate_limit('test:key', 3, 60); assert ok, 'first 3 allowed'; end loop;
  ok := public.check_rate_limit('test:key', 3, 60);
  assert not ok, '4th request should be limited';
end $$;

-- 9. Monthly earnings authorisation
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  begin
    perform * from public.creator_monthly_earnings('00000000-0000-0000-0000-00000000000a', 12);
    raise exception 'other user read earnings';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from public.creator_monthly_earnings(auth.uid(), 12)) = 12, '12 months returned';
end $$;

-- 10. Supporter can see own contribution; anon sees nothing
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.contributions) = 1, 'supporter sees own contribution';
end $$;
set local role anon;
set local request.jwt.claim.sub = '';
do $$ begin
  assert (select count(*) from public.contributions) = 0, 'anon sees no contributions';
  assert (select count(*) from public.profiles where username = 'asha') = 1, 'anon sees public creator';
end $$;
reset role;

rollback;
\echo 'All schema tests passed'
