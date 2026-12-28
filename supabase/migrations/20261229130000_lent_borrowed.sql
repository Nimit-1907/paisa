-- Paisa: money lent to and borrowed from people.
--
-- "Rahul owes me ₹1,200 from Goa" had nowhere to live. It is not spending,
-- so it is not a record: it is its own ledger, one row per movement, each
-- through one of the user's accounts so that account's balance stays true.
--
--   lent        money out of the account, owed to you
--   borrowed    money into the account, owed by you
--   got_back    money into the account, settling what was lent
--   paid_back   money out of the account, settling what was borrowed
--
-- account_balances, account_usage and balance_series count them, so a lend
-- lowers the bank's balance, an account with lending on it is "in use", and
-- the Analysis balance line agrees. people_balances says what each person
-- owes (below zero when you owe them) and, while anything is owed, the
-- latest due date given.

create table public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index people_user_name_key
  on public.people (user_id, lower(btrim(name)));

create type public.debt_kind as enum ('lent', 'borrowed', 'got_back', 'paid_back');

create table public.debt_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  kind public.debt_kind not null,
  amount bigint not null check (amount > 0),
  -- Restrict: an account with lending on it is archived, not deleted.
  account_id uuid not null references public.accounts (id) on delete restrict,
  occurred_at timestamptz not null default now(),
  -- When it is meant to be settled; lent and borrowed only.
  due_on date,
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint debt_movements_due_check check (
    due_on is null or kind in ('lent', 'borrowed')
  )
);

create index debt_movements_person_idx on public.debt_movements (person_id, occurred_at);
create index debt_movements_account_idx on public.debt_movements (account_id);
create index debt_movements_user_idx on public.debt_movements (user_id, occurred_at);

comment on table public.debt_movements is
  'Money lent to or borrowed from a person, and settled, each through one of the user''s accounts.';

create trigger people_set_updated_at
  before update on public.people
  for each row execute function public.set_updated_at();

create trigger debt_movements_set_updated_at
  before update on public.debt_movements
  for each row execute function public.set_updated_at();

-- A movement's person and account must be the user's own: RLS decides which
-- rows you may touch, not which ids you may write into a column.
create function public.check_debt_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.check_account_owner(new.user_id, new.account_id);
  if not exists (
    select 1 from public.people p
    where p.id = new.person_id and p.user_id = new.user_id
  ) then
    raise exception 'person % does not belong to user %', new.person_id, new.user_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger debt_movements_check_refs
  before insert or update on public.debt_movements
  for each row execute function public.check_debt_refs();

alter table public.people enable row level security;
alter table public.debt_movements enable row level security;

create policy "people_select_own" on public.people for select to authenticated
  using (user_id = (select auth.uid()));
create policy "people_insert_own" on public.people for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "people_update_own" on public.people for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "people_delete_own" on public.people for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "debt_movements_select_own" on public.debt_movements for select to authenticated
  using (user_id = (select auth.uid()));
create policy "debt_movements_insert_own" on public.debt_movements for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "debt_movements_update_own" on public.debt_movements for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "debt_movements_delete_own" on public.debt_movements for delete to authenticated
  using (user_id = (select auth.uid()));

-- -------------------------------------------------------------- views ---

create view public.people_balances
with (security_invoker = true)
as
with signed as (
  select
    d.id,
    d.person_id,
    d.kind,
    d.due_on,
    d.occurred_at,
    d.created_at,
    case d.kind
      when 'lent' then d.amount
      when 'got_back' then -d.amount
      when 'borrowed' then -d.amount
      when 'paid_back' then d.amount
    end as delta
  from public.debt_movements d
),
-- Every movement in one fixed order per person. Back-dated movements share
-- an instant (local midday), so the time alone cannot order them; the
-- position can.
running as (
  select
    s.*,
    row_number() over w as pos,
    sum(s.delta) over w as after,
    sum(s.delta) over w - s.delta as before
  from signed s
  window w as (
    partition by s.person_id
    order by s.occurred_at, s.created_at, s.id
    rows between unbounded preceding and current row
  )
),
-- Where the debt owed now began: the first movement, the first after the
-- balance came back to nothing, or the one that turned who owes whom the
-- other way. A due date from before it belongs to a debt already settled
-- or offset.
started as (
  select r.person_id, max(r.pos) as started_pos
  from running r
  where r.after <> 0
    and (r.before = 0 or sign(r.before) <> sign(r.after))
  group by r.person_id
),
totals as (
  select
    s.person_id,
    coalesce(sum(s.delta), 0)::bigint as owed,
    max(s.occurred_at) as last_at
  from signed s
  group by s.person_id
),
-- What is owed now, as a queue: the movements of the debt that began at
-- `started`, earliest settle-by date first (undated last), with whatever
-- has been paid back since taken off the front. The first entry still
-- unpaid gives the due date and how much is due on it.
segment as (
  -- The movement that began this debt counts only for what was left after
  -- it: borrowing 300 from someone who owed you 100 is a debt of 200.
  select
    r.person_id,
    r.pos,
    r.due_on,
    case when r.pos = b.started_pos then r.after else r.delta end as delta
  from running r
  join started b on b.person_id = r.person_id
  where r.pos >= b.started_pos
),
debts as (
  select g.person_id, g.pos, g.due_on, abs(g.delta) as amount
  from segment g
  join totals t on t.person_id = g.person_id
  where t.owed <> 0 and sign(g.delta) = sign(t.owed)
),
repaid as (
  select g.person_id, sum(abs(g.delta)) as amount
  from segment g
  join totals t on t.person_id = g.person_id
  where t.owed <> 0 and sign(g.delta) <> sign(t.owed)
  group by g.person_id
),
queue as (
  select
    d.person_id,
    d.pos,
    d.due_on,
    d.amount,
    sum(d.amount) over (
      partition by d.person_id
      order by d.due_on nulls last, d.pos
      rows between unbounded preceding and current row
    ) - coalesce(r.amount, 0) as left_after
  from debts d
  left join repaid r on r.person_id = d.person_id
),
due as (
  select distinct on (q.person_id)
    q.person_id,
    q.due_on,
    least(q.amount, q.left_after) as due_amount
  from queue q
  where q.left_after > 0
  order by q.person_id, q.due_on nulls last, q.pos
)
select
  p.id as person_id,
  p.user_id,
  p.name,
  coalesce(t.owed, 0)::bigint as owed,
  t.last_at,
  d.due_on,
  case when d.due_on is not null then d.due_amount end::bigint as due_amount
from public.people p
left join totals t on t.person_id = p.id
left join due d on d.person_id = p.id;

comment on view public.people_balances is
  'Per person: what they owe you (below zero when you owe them), the last movement, and the next settle-by date on what is owed now with how much is due on it.';

grant select on table public.people_balances to authenticated;
revoke all on table public.people_balances from anon;

create or replace view public.account_balances
with (security_invoker = true) as
with movements as (
  select
    t.user_id,
    t.account_id,
    case when t.type = 'income' then t.amount else -t.amount end as delta
  from public.transactions t
  union all
  select
    t.user_id,
    t.to_account_id as account_id,
    t.amount as delta
  from public.transactions t
  where t.type = 'transfer' and t.to_account_id is not null
  union all
  select
    d.user_id,
    d.account_id,
    case when d.kind in ('borrowed', 'got_back') then d.amount else -d.amount end
  from public.debt_movements d
)
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.type,
  a.icon,
  a.include_in_total,
  a.archived,
  a.sort_order,
  a.initial_balance,
  (a.initial_balance::numeric + coalesce(sum(m.delta), 0))::bigint as balance,
  count(m.delta)::integer as movement_count
from public.accounts a
left join movements m on m.account_id = a.id and m.user_id = a.user_id
group by a.id;

comment on view public.account_balances is
  'Per-account current balance: initial_balance + income - expense +/- transfers +/- lending and borrowing.';

create or replace view public.account_usage
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  (
    (select count(*) from public.transactions t
      where t.account_id = a.id or t.to_account_id = a.id)
    + (select count(*) from public.debt_movements d where d.account_id = a.id)
  )::integer as transaction_count,
  (
    select count(*)
    from public.recurring_rules r
    where r.account_id = a.id
       or r.to_account_id = a.id
  )::integer as recurring_rule_count
from public.accounts a;

comment on view public.account_usage is
  'Per account: how many records (lending included) and recurring rules reference it.';

-- ------------------------------------------------------ analysis line ---

CREATE OR REPLACE FUNCTION public.balance_series(p_from date, p_to date, p_bucket text, p_account_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(bucket_start date, balance bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_tz text := public.user_timezone();
  v_starts_at timestamptz;
begin
  perform public.assert_bucket(p_from, p_to, p_bucket);

  v_starts_at := (p_from::timestamp at time zone v_tz);

  return query
  with accounts as (
    select a.id, a.initial_balance
    from public.accounts a
    where a.user_id = v_user
      and (
        case when p_account_id is null
          -- Archived accounts are left out of "all", as the Accounts
          -- total leaves them out; chosen by id, one still draws its line.
          then a.include_in_total and not a.archived
          else a.id = p_account_id
        end
      )
  ),
  -- Both legs of a transfer, as a signed delta against one account.
  movements as (
    select
      t.account_id,
      t.occurred_at,
      case when t.type = 'income' then t.amount else -t.amount end as delta
    from public.transactions t
    where t.user_id = v_user

    union all

    select
      t.to_account_id,
      t.occurred_at,
      t.amount
    from public.transactions t
    where t.user_id = v_user
      and t.type = 'transfer'
      and t.to_account_id is not null

    union all

    -- Lending and borrowing move money through an account too.
    select
      d.account_id,
      d.occurred_at,
      case when d.kind in ('borrowed', 'got_back') then d.amount else -d.amount end
    from public.debt_movements d
    where d.user_id = v_user
  ),
  scoped as (
    select m.occurred_at, m.delta
    from movements m
    join accounts a on a.id = m.account_id
  ),
  opening as (
    select
      (select coalesce(sum(a.initial_balance), 0) from accounts a)
      + coalesce(
          (select sum(s.delta) from scoped s where s.occurred_at < v_starts_at),
          0
        ) as amount
  ),
  buckets as (
    select public.bucket_starts(p_from, p_to, p_bucket) as starts_on
  ),
  per_bucket as (
    select
      date_trunc(
        p_bucket,
        ((s.occurred_at at time zone v_tz)::date)::timestamp
      )::date as starts_on,
      sum(s.delta) as delta
    from scoped s, public.local_day_range(p_from, p_to) b
    where s.occurred_at >= b.starts_at
      and s.occurred_at < b.ends_at
    group by 1
  )
  select
    k.starts_on,
    ((select o.amount from opening o)
      + coalesce(
          sum(coalesce(p.delta, 0)) over (order by k.starts_on),
          0
        ))::bigint
  from buckets k
  left join per_bucket p on p.starts_on = k.starts_on
  order by k.starts_on;
end;
$function$;

-- ------------------------------------------------------------ currency ---

CREATE OR REPLACE FUNCTION public.change_currency(p_code text, p_symbol text, p_decimals smallint)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_old smallint;
  v_factor numeric;
  v_touched integer := 0;
begin
  if v_user is null then
    raise exception 'change_currency() needs an authenticated user'
      using errcode = '42501';
  end if;

  if p_decimals < 0 or p_decimals > 3 then
    raise exception 'decimal places must be between 0 and 3'
      using errcode = '22023';
  end if;

  select pr.decimal_places into v_old
  from public.profiles pr
  where pr.id = v_user
  for update;

  if v_old is null then
    raise exception 'no profile for this user' using errcode = 'P0002';
  end if;

  update public.profiles pr
  set currency_code = p_code,
      currency_symbol = p_symbol,
      decimal_places = p_decimals
  where pr.id = v_user;

  if v_old = p_decimals then
    return 0;
  end if;

  -- 10^(new - old): greater than one when gaining decimals, a fraction when
  -- losing them. numeric throughout, rounded once at the end, so nothing is
  -- lost to binary floating point on the way.
  v_factor := power(10::numeric, (p_decimals - v_old)::numeric);

  with updated as (
    update public.transactions t
    set amount = greatest(1, round(t.amount::numeric * v_factor)::bigint)
    where t.user_id = v_user
    returning 1
  )
  select count(*)::integer into v_touched from updated;

  -- An opening balance may legitimately be zero or negative, so it is not
  -- floored the way an amount is.
  update public.accounts a
  set initial_balance = round(a.initial_balance::numeric * v_factor)::bigint,
      credit_limit = case when a.credit_limit is null then null
        else greatest(1, round(a.credit_limit::numeric * v_factor)::bigint) end
  where a.user_id = v_user;

  update public.budgets b
  set amount = greatest(1, round(b.amount::numeric * v_factor)::bigint)
  where b.user_id = v_user;

  update public.recurring_rules r
  set amount = greatest(1, round(r.amount::numeric * v_factor)::bigint)
  where r.user_id = v_user;

  -- Investments keep money in the same minor units. Every column is
  -- positive-or-null by its CHECK, so each is floored at one unit like an
  -- amount; a null stays null.
  update public.investment_goals g
  set target_amount = greatest(1, round(g.target_amount::numeric * v_factor)::bigint)
  where g.user_id = v_user and g.target_amount is not null;

  update public.investments i
  set maturity_amount = case when i.maturity_amount is null then null
        else greatest(1, round(i.maturity_amount::numeric * v_factor)::bigint) end,
      sched_amount = case when i.sched_amount is null then null
        else greatest(1, round(i.sched_amount::numeric * v_factor)::bigint) end
  where i.user_id = v_user;

  -- Lending is rescaled through each person's running total, not movement
  -- by movement: rounding each on its own could leave a settled person
  -- owing one unit (₹10.00 repaid as 4.50 + 5.50 becomes 10, 5 and 6).
  -- Each movement becomes the step between two rounded totals, so every
  -- person's net is kept exactly. A movement whose step rounds to nothing
  -- is removed rather than floored at one: in the new currency it moved no
  -- money, and a floored unit would reopen a settled debt.
  with running as (
    select
      d.id,
      sum(case d.kind
            when 'lent' then d.amount when 'paid_back' then d.amount
            else -d.amount end) over w as after,
      sum(case d.kind
            when 'lent' then d.amount when 'paid_back' then d.amount
            else -d.amount end) over w
        - case d.kind
            when 'lent' then d.amount when 'paid_back' then d.amount
            else -d.amount end as before
    from public.debt_movements d
    where d.user_id = v_user
    window w as (
      partition by d.person_id
      order by d.occurred_at, d.created_at, d.id
      rows between unbounded preceding and current row
    )
  ),
  steps as (
    select
      r.id,
      abs(round(r.after::numeric * v_factor) - round(r.before::numeric * v_factor))::bigint
        as step
    from running r
  ),
  gone as (
    delete from public.debt_movements dm
    using steps st
    where dm.id = st.id and st.step = 0
    returning dm.id
  )
  update public.debt_movements dm
  set amount = st.step
  from steps st
  where dm.id = st.id and st.step <> 0;

  update public.month_budgets m
  set amount = greatest(1, round(m.amount::numeric * v_factor)::bigint)
  where m.user_id = v_user;

  update public.investment_entries e
  set amount = greatest(1, round(e.amount::numeric * v_factor)::bigint),
      price = case when e.price is null then null
        else greatest(1, round(e.price::numeric * v_factor)::bigint) end
  where e.user_id = v_user;

  return v_touched;
end;
$function$;

-- ----------------------------------------------------------- settling ---

-- Settles part or all of what one person owes either way. The person's row
-- is held for the length of the call, so two settlements at once (two tabs,
-- two phones) take turns and the second cannot pay back more than is left.
-- Which way the money moves follows from who owes whom.
create function public.settle_debt(
  p_person_id uuid,
  p_amount bigint,
  p_account_id uuid
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owed bigint;
begin
  if v_user is null then
    raise exception 'settle_debt() needs an authenticated user'
      using errcode = '42501';
  end if;

  perform 1 from public.people p
  where p.id = p_person_id and p.user_id = v_user
  for update;
  if not found then
    raise exception 'no such person' using errcode = 'P0002';
  end if;

  select b.owed into v_owed
  from public.people_balances b
  where b.person_id = p_person_id;

  if coalesce(v_owed, 0) = 0 then
    raise exception 'nothing is owed' using errcode = '22023';
  end if;
  if p_amount <= 0 or p_amount > abs(v_owed) then
    raise exception 'more than is owed' using errcode = '22003';
  end if;

  insert into public.debt_movements (user_id, person_id, kind, amount, account_id)
  values (
    v_user, p_person_id,
    case when v_owed > 0 then 'got_back' else 'paid_back' end::public.debt_kind,
    p_amount, p_account_id
  );

  -- What is left owed, in absolute terms.
  return abs(v_owed) - p_amount;
end;
$$;

comment on function public.settle_debt(uuid, bigint, uuid) is
  'Settles part or all of what a person owes either way, holding their row so two settlements cannot overpay. Returns what is left.';

revoke all on function public.settle_debt(uuid, bigint, uuid) from public, anon;
grant execute on function public.settle_debt(uuid, bigint, uuid) to authenticated;

-- -------------------------------------------------------- recording ---

-- A lend or a borrow, and the person it is with, in one transaction: a new
-- name is a new person, found case-insensitively, and if the movement
-- cannot be written (an account gone in another tab) no empty person is
-- left behind.
create function public.record_debt(
  p_person_id uuid,
  p_person_name text,
  p_kind public.debt_kind,
  p_amount bigint,
  p_account_id uuid,
  p_occurred_at timestamptz,
  p_due_on date,
  p_note text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_person uuid := p_person_id;
begin
  if v_user is null then
    raise exception 'record_debt() needs an authenticated user'
      using errcode = '42501';
  end if;
  if p_kind not in ('lent', 'borrowed') then
    raise exception 'only a lend or a borrow starts a debt' using errcode = '22023';
  end if;

  if v_person is null then
    if coalesce(btrim(p_person_name), '') = '' then
      raise exception 'who was it?' using errcode = '22023';
    end if;
    select p.id into v_person
    from public.people p
    where p.user_id = v_user and lower(btrim(p.name)) = lower(btrim(p_person_name));
    if v_person is null then
      insert into public.people (user_id, name)
      values (v_user, btrim(p_person_name))
      returning id into v_person;
    end if;
  end if;

  insert into public.debt_movements (
    user_id, person_id, kind, amount, account_id, occurred_at, due_on, note
  )
  values (
    v_user, v_person, p_kind, p_amount, p_account_id,
    coalesce(p_occurred_at, now()), p_due_on, nullif(btrim(p_note), '')
  );

  return v_person;
end;
$$;

comment on function public.record_debt(uuid, text, public.debt_kind, bigint, uuid, timestamptz, date, text) is
  'Records a lend or a borrow, adding the person in the same transaction when the name is new. Returns the person.';

revoke all on function public.record_debt(uuid, text, public.debt_kind, bigint, uuid, timestamptz, date, text) from public, anon;
grant execute on function public.record_debt(uuid, text, public.debt_kind, bigint, uuid, timestamptz, date, text) to authenticated;

-- A settle-by date before the movement itself means nothing; the form
-- clears one, and the database refuses what gets past it.
alter table public.debt_movements
  add constraint debt_movements_due_after_check check (
    due_on is null or due_on >= (occurred_at at time zone 'UTC')::date - 1
  );
