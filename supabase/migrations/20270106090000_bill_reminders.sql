-- Paisa: a notification the morning before a bill is due.
--
-- pg_cron looks every quarter of an hour (9 am in India is half past in UTC).
-- When somebody has something to be told, it calls the app, and the app takes
-- what is due with take_reminders(), sends it, and says what became of it
-- with settle_reminders(). Both ask for a secret this migration makes and
-- only the database keeps, so the app needs no key that reads everybody's
-- data, and nobody has to copy one.
--
-- Where the app lives is the vault secret `reminder_url`. Without it nothing
-- is ever called: that is every local copy. docs/reminders.md has the set-up.

create extension if not exists pg_net;

-- Devices --------------------------------------------------------------------

create table public.reminder_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The sign-in that turned reminders on. When it ends, so do they.
  session_id uuid not null,
  -- The app posts to this address, so only the browsers' own push services.
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}=*$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}=*$'),
  created_at timestamptz not null default now()
);

comment on table public.reminder_devices is
  'Browsers that asked for bill reminders, each tied to the session that asked.';

create index reminder_devices_user_idx on public.reminder_devices (user_id);

alter table public.reminder_devices enable row level security;

-- No insert or update policy: a device is saved by save_reminder_device().
create policy "reminder_devices_select_own"
  on public.reminder_devices for select to authenticated
  using (user_id = (select auth.uid()));
create policy "reminder_devices_delete_own"
  on public.reminder_devices for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.reminder_devices from anon, authenticated;
grant select, delete on public.reminder_devices to authenticated;

-- What was sent --------------------------------------------------------------

create table public.reminders_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  due_on date not null,
  tries smallint not null default 1,
  taken_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (user_id, due_on)
);

comment on table public.reminders_sent is
  'One row for each day a user was reminded of, so no day is told twice.';

-- The scheduler's own notes: no policy, so no user reads or writes them.
alter table public.reminders_sent enable row level security;
revoke all on public.reminders_sent from anon, authenticated;

-- Turning them on ------------------------------------------------------------

create function public.save_reminder_device(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_session uuid := nullif((select auth.jwt()) ->> 'session_id', '')::uuid;
begin
  if v_user is null or v_session is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  -- A browser has one address whoever is signed in, so the last person to
  -- turn reminders on there takes it over. That is why this is a function:
  -- row security would refuse to touch the previous person's row.
  insert into public.reminder_devices (user_id, session_id, endpoint, p256dh, auth)
  values (v_user, v_session, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        session_id = excluded.session_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        created_at = now();

  -- Ten is more devices than anybody has; the oldest make room.
  delete from public.reminder_devices d
  where d.id in (
    select o.id from public.reminder_devices o
    where o.user_id = v_user
    order by o.created_at desc, o.id
    offset 10
  );
end;
$$;

revoke all on function public.save_reminder_device(text, text, text)
  from public, anon;
grant execute on function public.save_reminder_device(text, text, text)
  to authenticated;

-- What is due ----------------------------------------------------------------

-- Everyone who should hear about tomorrow now: 9 am to 9 pm where they are,
-- with a device still signed in, and not told yet.
create function public.reminders_due(p_now timestamptz default now())
returns table (
  user_id uuid,
  due_on date,
  -- Until their midnight, when "tomorrow" stops being true.
  seconds_left integer,
  bills jsonb
)
language sql
stable
set search_path = ''
as $$
  with people as (
    select p.id, l.at::date + 1 as tomorrow,
           extract(epoch from (l.at::date + 1) - l.at)::integer as seconds_left
    from public.profiles p
    cross join lateral (
      select p_now at time zone coalesce(p.timezone, 'Asia/Kolkata') as at
    ) l
    where l.at::time >= time '09:00'
      and l.at::time < time '21:00'
      and exists (
        select 1 from public.reminder_devices d
        join auth.sessions s on s.id = d.session_id and s.user_id = d.user_id
        where d.user_id = p.id
          and (s.not_after is null or s.not_after > p_now)
      )
      and not exists (
        select 1 from public.reminders_sent r
        where r.user_id = p.id
          and r.due_on = l.at::date + 1
          and (r.sent_at is not null
               or r.tries >= 5
               or r.taken_at > p_now - interval '10 minutes')
      )
  ),
  bills as (
    select p.id, 'rule' as kind, r.id as ref,
           coalesce(nullif(btrim(r.note), ''), c.name, 'A bill') as name,
           r.amount
    from people p
    join public.recurring_rules r on r.user_id = p.id
    left join public.categories c on c.id = r.category_id
    where r.active
      and r.type = 'expense'
      -- Past tomorrow already: this one was paid early.
      and r.next_run_on <= p.tomorrow
      and (r.end_date is null or r.end_date >= p.tomorrow)
      and not (p.tomorrow = any (r.skipped_dates))
      and public.recurrence_after(
            r.start_date, r.frequency, r.interval_count, r.anchor_day, p.tomorrow
          ) = p.tomorrow
    union all
    select p.id, 'card', a.id, a.name || ' bill', -b.balance
    from people p
    join public.accounts a on a.user_id = p.id
    join public.account_balances b on b.account_id = a.id
    where a.type = 'card'
      and not a.archived
      and b.balance < 0
      -- Due on the 31st is due on the last day of a short month.
      and least(
            a.due_day,
            extract(day from date_trunc('month', p.tomorrow) + interval '1 month - 1 day')
          ) = extract(day from p.tomorrow)
  )
  select p.id, p.tomorrow, p.seconds_left,
         jsonb_agg(
           jsonb_build_object(
             'kind', b.kind, 'id', b.ref, 'name', b.name,
             -- Text: a bigint can be more than a JavaScript number holds.
             'amount', b.amount::text
           )
           order by b.amount desc, b.name
         )
  from people p
  join bills b on b.id = p.id
  group by p.id, p.tomorrow, p.seconds_left;
$$;

revoke all on function public.reminders_due(timestamptz)
  from public, anon, authenticated;

-- The app's two calls --------------------------------------------------------

create function public.check_reminder_secret(p_secret text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Digests, so how long the comparison takes says nothing about the secret.
  if not exists (
    select 1 from vault.decrypted_secrets v
    where v.name = 'reminder_secret'
      and extensions.digest(v.decrypted_secret, 'sha256')
        = extensions.digest(coalesce(p_secret, ''), 'sha256')
  ) then
    raise exception 'Not the scheduler' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.check_reminder_secret(text)
  from public, anon, authenticated;

create function public.take_reminders(p_secret text)
returns table (
  user_id uuid,
  due_on date,
  seconds_left integer,
  currency_symbol text,
  decimal_places smallint,
  bills jsonb,
  devices jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.check_reminder_secret(p_secret);

  return query
  with due as (
    select * from public.reminders_due() limit 100
  ),
  taken as (
    insert into public.reminders_sent as r (user_id, due_on)
    select d.user_id, d.due_on from due d
    on conflict (user_id, due_on) do update
      set tries = r.tries + 1, taken_at = now()
      -- Asked again under the row's lock: of two calls at once, one gets it.
      where r.sent_at is null and r.taken_at <= now() - interval '10 minutes'
    returning r.user_id, r.due_on
  )
  select d.user_id, d.due_on, d.seconds_left,
         p.currency_symbol, p.decimal_places, d.bills,
         (
           select jsonb_agg(jsonb_build_object(
             'id', v.id, 'endpoint', v.endpoint,
             'p256dh', v.p256dh, 'auth', v.auth
           ))
           from public.reminder_devices v
           join auth.sessions s on s.id = v.session_id and s.user_id = v.user_id
           where v.user_id = d.user_id
             and (s.not_after is null or s.not_after > now())
         )
  from taken t
  join due d on d.user_id = t.user_id and d.due_on = t.due_on
  join public.profiles p on p.id = d.user_id;
end;
$$;

-- p_sent: [{user_id, due_on}] that reached a device. p_gone: devices whose
-- browser has taken the permission back.
create function public.settle_reminders(p_secret text, p_sent jsonb, p_gone uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_reminder_secret(p_secret);

  update public.reminders_sent r
  set sent_at = now()
  from jsonb_to_recordset(p_sent) as s (user_id uuid, due_on date)
  where r.user_id = s.user_id and r.due_on = s.due_on;

  delete from public.reminder_devices where id = any (p_gone);

  -- Signed out for good, and notes no one will ask about again.
  delete from public.reminder_devices d
  where not exists (select 1 from auth.sessions s where s.id = d.session_id);
  delete from public.reminders_sent where due_on < current_date - 30;
end;
$$;

-- Without a session: the secret is what opens them.
revoke all on function public.take_reminders(text) from public, authenticated;
revoke all on function public.settle_reminders(text, jsonb, uuid[])
  from public, authenticated;
grant execute on function public.take_reminders(text) to anon;
grant execute on function public.settle_reminders(text, jsonb, uuid[]) to anon;

-- The clock ------------------------------------------------------------------

create function public.ping_reminders()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url
  from vault.decrypted_secrets where name = 'reminder_url';
  if v_url is null or not exists (select 1 from public.reminders_due()) then
    return false;
  end if;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets where name = 'reminder_secret';

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'authorization', 'Bearer ' || v_secret
    ),
    timeout_milliseconds := 30000
  );
  return true;
end;
$$;

revoke all on function public.ping_reminders() from public, anon, authenticated;

select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'reminder_secret',
  'What the bill reminder clock shows the app. Made by a migration.'
)
where not exists (select 1 from vault.secrets where name = 'reminder_secret');

select cron.unschedule(jobid) from cron.job where jobname = 'paisa-bill-reminders';
select cron.schedule(
  'paisa-bill-reminders',
  '*/15 * * * *',
  'select public.ping_reminders()'
);
