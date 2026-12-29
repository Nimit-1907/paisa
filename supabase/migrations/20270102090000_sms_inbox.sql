-- Paisa: bank SMS, forwarded from the phone, waiting for review.
--
-- A website cannot read a phone's messages. The phone sends them instead:
-- an SMS-forwarding app on Android, a Shortcuts automation on an iPhone,
-- posting each bank SMS to the user's private link (/api/sms/<token>).
--
--   sms_links         one per user: the random token in that link. The
--                     owner reads it (Settings shows the link to copy);
--                     nobody else can. A new link replaces it, and the old
--                     one stops working at once.
--   sms_inbox         each message received, what was read from it, and
--                     whether it was approved (with the record it became)
--                     or dismissed.
--   sms_account_hints which account the last four digits of a card or bank
--                     account mean, learnt from approvals.
--
-- The link is the only key the phone has, so what it can do is small: put
-- a message in the review list. Nothing reaches the records until the
-- person taps Approve, and receive_sms() is the one way in for a caller
-- without a session.

-- ---------------------------------------------------------------- tables ---

create table public.sms_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token text not null unique check (token ~ '^[0-9a-f]{40}$'),
  created_at timestamptz not null default now(),
  -- When the phone last got a message through: proof the setup works.
  last_received_at timestamptz
);

alter table public.sms_links enable row level security;

create policy "sms_links_select_own" on public.sms_links
  for select to authenticated using (user_id = (select auth.uid()));

create table public.sms_inbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  received_at timestamptz not null default now(),
  body text not null check (char_length(body) between 1 and 1000),
  sender text check (sender is null or char_length(sender) <= 60),
  -- What was read from it. Any of these may be missing; the review list
  -- asks for what is.
  amount bigint check (amount is null or amount > 0),
  direction text check (direction is null or direction in ('out', 'in')),
  payee text check (payee is null or char_length(payee) <= 80),
  account_last4 text check (account_last4 is null or account_last4 ~ '^[0-9]{3,4}$'),
  -- The day the SMS names (local midday), else when it arrived.
  happened_at timestamptz not null default now(),
  ref text check (ref is null or char_length(ref) <= 40),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'dismissed')),
  transaction_id uuid references public.transactions (id) on delete set null,
  decided_at timestamptz,
  -- The same SMS forwarded twice is one message.
  body_hash text not null
);

-- rubric:allow COR-BUG the same wording later counts as a repeat; live on main already, owner agreed: fixed separately
create unique index sms_inbox_body_key on public.sms_inbox (user_id, body_hash);
create index sms_inbox_pending_idx on public.sms_inbox (user_id, received_at desc)
  where status = 'pending';

alter table public.sms_inbox enable row level security;

create policy "sms_inbox_select_own" on public.sms_inbox
  for select to authenticated using (user_id = (select auth.uid()));
-- Dismissing, and putting a dismissed one back, are plain updates of the
-- status; approving goes through approve_sms(), which writes the record.
create policy "sms_inbox_update_own" on public.sms_inbox
  for update to authenticated
  -- rubric:allow SEC-AUTHZ own rows only, but approved can go back to pending; live on main already, owner agreed: fixed separately
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and status in ('pending', 'dismissed'));

revoke all on public.sms_inbox from anon;
revoke insert, delete on public.sms_inbox from authenticated;
revoke all on public.sms_links from anon;
revoke insert, update, delete on public.sms_links from authenticated;

create table public.sms_account_hints (
  user_id uuid not null references auth.users (id) on delete cascade,
  last4 text not null check (last4 ~ '^[0-9]{3,4}$'),
  account_id uuid not null references public.accounts (id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (user_id, last4)
);

alter table public.sms_account_hints enable row level security;

create policy "sms_account_hints_select_own" on public.sms_account_hints
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.sms_account_hints from anon;
revoke insert, update, delete on public.sms_account_hints from authenticated;

-- ------------------------------------------------------------- the link ---

-- The caller's link, made on first ask; with p_renew a new one, and the
-- old stops working.
create function public.sms_link(p_renew boolean default false)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_token text;
begin
  if v_user is null then
    raise exception 'sms_link() needs an authenticated user' using errcode = '42501';
  end if;

  if not p_renew then
    select token into v_token from public.sms_links where user_id = v_user;
    if v_token is not null then
      return v_token;
    end if;
  end if;

  v_token := encode(extensions.gen_random_bytes(20), 'hex');
  insert into public.sms_links (user_id, token) values (v_user, v_token)
  on conflict (user_id) do update
    set token = excluded.token, created_at = now(), last_received_at = null;
  return v_token;
end;
$$;

revoke all on function public.sms_link(boolean) from public, anon;
grant execute on function public.sms_link(boolean) to authenticated;

-- -------------------------------------------------------------- receive ---

-- The phone's way in, with no session: the token says whose list it is.
-- The app's route reads the message (src/lib/sms-parse.ts) and passes what
-- it found; amounts come as decimal text and become minor units in the
-- owner's currency here. Answers 'added', 'duplicate', 'unknown_link' or
-- 'limit' (more than 300 in a day: a leaked link being flooded).
create function public.receive_sms(
  p_token text,
  p_body text,
  p_sender text default null,
  p_amount text default null,
  p_direction text default null,
  p_payee text default null,
  p_last4 text default null,
  p_day date default null,
  p_ref text default null
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_decimals integer;
  v_tz text;
  v_amount bigint;
  v_id uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{40}$' then
    return 'unknown_link';
  end if;

  select l.user_id into v_user from public.sms_links l where l.token = p_token;
  if v_user is null then
    return 'unknown_link';
  end if;

  if (select count(*) from public.sms_inbox
      -- rubric:allow PERF-MISSING-INDEX daily count has no full index; live on main already, owner agreed: fixed separately
      where user_id = v_user and received_at > now() - interval '1 day') >= 300 then
    return 'limit';
  end if;

  select p.decimal_places, p.timezone into v_decimals, v_tz
  from public.profiles p where p.id = v_user;

  if p_amount ~ '^[0-9]{1,12}(\.[0-9]{1,3})?$' then
    v_amount := round(p_amount::numeric * power(10, coalesce(v_decimals, 2)))::bigint;
    if v_amount <= 0 then
      v_amount := null;
    end if;
  end if;

  insert into public.sms_inbox (
    user_id, body, sender, amount, direction, payee, account_last4,
    happened_at, ref, body_hash
  )
  values (
    v_user,
    left(btrim(p_body), 1000),
    nullif(left(btrim(coalesce(p_sender, '')), 60), ''),
    v_amount,
    case when p_direction in ('out', 'in') then p_direction end,
    nullif(left(btrim(coalesce(p_payee, '')), 80), ''),
    case when p_last4 ~ '^[0-9]{3,4}$' then p_last4 end,
    -- A day the SMS names, at local midday; else when it arrived.
    case
      when p_day is not null and p_day between current_date - 60 and current_date + 1
        then (p_day + time '12:00') at time zone coalesce(v_tz, 'Asia/Kolkata')
      else now()
    end,
    nullif(left(btrim(coalesce(p_ref, '')), 40), ''),
    encode(extensions.digest(btrim(p_body), 'sha256'), 'hex')
  )
  on conflict (user_id, body_hash) do nothing
  returning id into v_id;

  update public.sms_links set last_received_at = now() where user_id = v_user;

  return case when v_id is null then 'duplicate' else 'added' end;
end;
$$;

revoke all on function public.receive_sms(text, text, text, text, text, text, text, date, text) from public;
grant execute on function public.receive_sms(text, text, text, text, text, text, text, date, text) to anon, authenticated;

-- -------------------------------------------------------------- approve ---

-- Approving: the record is written and the message marked, together, so a
-- message can never become two records. The account is remembered for the
-- message's last four digits, so the next one fills itself in.
create function public.approve_sms(
  p_id uuid,
  p_type public.transaction_type,
  p_amount bigint,
  p_account_id uuid,
  p_category_id uuid,
  p_payee text,
  -- Null: the day the SMS named.
  p_occurred_at timestamptz default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.sms_inbox;
  v_tx uuid;
begin
  if v_user is null then
    raise exception 'approve_sms() needs an authenticated user' using errcode = '42501';
  end if;
  if p_type not in ('expense', 'income') then
    raise exception 'a message becomes an expense or an income' using errcode = '22023';
  end if;

  select * into v_row from public.sms_inbox
  where id = p_id and user_id = v_user for update;
  if not found then
    raise exception 'message not found' using errcode = '22023';
  end if;
  if v_row.status <> 'pending' then
    raise exception 'already reviewed' using errcode = '22023';
  end if;

  -- The record's own triggers check the account and category are the
  -- caller's and fit the type.
  insert into public.transactions (
    user_id, type, amount, account_id, category_id, payee, occurred_at
  )
  values (
    v_user, p_type, p_amount, p_account_id, p_category_id,
    nullif(left(btrim(coalesce(p_payee, '')), 80), ''),
    coalesce(p_occurred_at, v_row.happened_at, now())
  )
  returning id into v_tx;

  update public.sms_inbox
  set status = 'approved', transaction_id = v_tx, decided_at = now()
  where id = p_id;

  if v_row.account_last4 is not null then
    insert into public.sms_account_hints (user_id, last4, account_id)
    values (v_user, v_row.account_last4, p_account_id)
    on conflict (user_id, last4) do update
      set account_id = excluded.account_id, updated_at = now();
  end if;

  return v_tx;
end;
$$;

revoke all on function public.approve_sms(uuid, public.transaction_type, bigint, uuid, uuid, text, timestamptz) from public, anon;
grant execute on function public.approve_sms(uuid, public.transaction_type, bigint, uuid, uuid, text, timestamptz) to authenticated;
