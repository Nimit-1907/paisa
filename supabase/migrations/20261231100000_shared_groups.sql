-- Paisa: shared groups, splitting bills and settling up.
--
--   split_groups       a group: its name, its currency (fixed when it is
--                      made, every amount in it is in that currency) and the
--                      invite link's token.
--   split_members      who is in it. A member with a user_id uses Paisa and
--                      sees the group; one without is a name somebody added,
--                      who can later claim that name by opening the link.
--   split_bills        what was spent, who paid, and how it was split.
--   split_shares       each member's part of a bill; they add up to it.
--   split_settlements  money one member paid another to settle up.
--
-- These are the first rows in Paisa that more than one person reads, so the
-- rule changes shape: not "user_id is you" but "you are a member of the
-- group". RLS lets members read; every write goes through the functions
-- below, which check membership and keep shares adding up.
--
-- The money that leaves or reaches your own accounts stays yours and
-- private. Paying a bill from an account posts your share as an expense (it
-- is what you spent) and the rest as money lent (it is coming back, so it is
-- not spending). Being paid back is money got back; paying somebody is an
-- expense, your share of what they paid. Those lent and got-back rows are
-- Lent and borrowed's own movements without a person, so every balance,
-- chart and month that already counts lending counts them, and the Lent and
-- borrowed screen, which lists people, does not.

-- ------------------------------------------- lending without a person ---

alter table public.debt_movements alter column person_id drop not null;

comment on column public.debt_movements.person_id is
  'Who it is between. Null for a shared group''s money (split_bills, split_settlements), which is settled in the group.';

create or replace function public.check_debt_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.check_account_owner(new.user_id, new.account_id);
  if new.person_id is not null and not exists (
    select 1 from public.people p
    where p.id = new.person_id and p.user_id = new.user_id
  ) then
    raise exception 'person % does not belong to user %', new.person_id, new.user_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- --------------------------------------------------------------- tables ---

create table public.split_groups (
  id uuid primary key default gen_random_uuid(),
  -- Who made it, and who may rename it, renew its link or delete it.
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  decimal_places smallint not null check (decimal_places between 0 and 3),
  invite_token text not null unique
    default encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index split_groups_user_idx on public.split_groups (user_id);

create table public.split_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.split_groups (id) on delete cascade,
  -- Null: a name only. Leaving keeps the name (and its history) and drops
  -- the link, so a deleted account does the same.
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);

create unique index split_members_user_key
  on public.split_members (group_id, user_id) where user_id is not null;
create unique index split_members_name_key
  on public.split_members (group_id, lower(btrim(name)));
create index split_members_user_idx on public.split_members (user_id);

-- References to a member are checked when the transaction commits, not at
-- once: deleting a group (or the account of the person who made it) removes
-- its members and its bills together, and a check at once would refuse the
-- members before the cascade had reached the bills that name them. A single
-- member is only removed through remove_split_member, which refuses one with
-- history, and the check at commit refuses it too.
create table public.split_bills (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.split_groups (id) on delete cascade,
  -- Who added it, and who may delete it. Kept as null if they delete their
  -- account: the bill still happened for everybody else.
  user_id uuid references auth.users (id) on delete set null,
  paid_by uuid not null references public.split_members (id)
    deferrable initially deferred,
  amount bigint not null check (amount > 0),
  note text not null check (char_length(btrim(note)) between 1 and 80),
  spent_on date not null,
  split text not null check (split in ('equal', 'exact')),
  -- What it posted to the adder's own accounts, when they paid it.
  expense_id uuid references public.transactions (id) on delete set null,
  lent_id uuid references public.debt_movements (id) on delete set null,
  created_at timestamptz not null default now()
);

create index split_bills_group_idx on public.split_bills (group_id, spent_on desc);
create index split_bills_paid_by_idx on public.split_bills (paid_by);

-- No user_id of its own: a share belongs to its bill, and is read and
-- written with it.
create table public.split_shares (
  bill_id uuid not null references public.split_bills (id) on delete cascade,
  member_id uuid not null references public.split_members (id)
    deferrable initially deferred,
  amount bigint not null check (amount >= 0),
  primary key (bill_id, member_id)
);

create index split_shares_member_idx on public.split_shares (member_id);

create table public.split_settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.split_groups (id) on delete cascade,
  -- Who recorded it, and who may delete it.
  user_id uuid references auth.users (id) on delete set null,
  from_member uuid not null references public.split_members (id)
    deferrable initially deferred,
  to_member uuid not null references public.split_members (id)
    deferrable initially deferred,
  amount bigint not null check (amount > 0),
  settled_on date not null,
  -- What it posted to the recorder's own accounts, if anything.
  expense_id uuid references public.transactions (id) on delete set null,
  got_back_id uuid references public.debt_movements (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint split_settlements_two_people check (from_member <> to_member)
);

create index split_settlements_group_idx on public.split_settlements (group_id, settled_on desc);
create index split_settlements_from_idx on public.split_settlements (from_member);
create index split_settlements_to_idx on public.split_settlements (to_member);

create trigger split_groups_set_updated_at
  before update on public.split_groups
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ RLS ---

-- Whether the caller is a member. Security definer so the policies below
-- can ask it without each policy reading split_members through its own
-- policy, which would recurse.
create function public.is_split_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.split_members m
    where m.group_id = p_group and m.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_split_member(uuid) from public, anon;
grant execute on function public.is_split_member(uuid) to authenticated;

alter table public.split_groups enable row level security;
alter table public.split_members enable row level security;
alter table public.split_bills enable row level security;
alter table public.split_shares enable row level security;
alter table public.split_settlements enable row level security;

-- Read only. The invite token is in split_groups, and members may see it:
-- they are who shares it.
create policy "split_groups_select_member" on public.split_groups
  for select to authenticated using (public.is_split_member(id));
create policy "split_members_select_member" on public.split_members
  for select to authenticated using (public.is_split_member(group_id));
create policy "split_bills_select_member" on public.split_bills
  for select to authenticated using (public.is_split_member(group_id));
create policy "split_shares_select_member" on public.split_shares
  for select to authenticated using (
    exists (
      select 1 from public.split_bills b
      where b.id = bill_id and public.is_split_member(b.group_id)
    )
  );
create policy "split_settlements_select_member" on public.split_settlements
  for select to authenticated using (public.is_split_member(group_id));

revoke insert, update, delete on
  public.split_groups, public.split_members, public.split_bills,
  public.split_shares, public.split_settlements
from anon, authenticated;
revoke select on
  public.split_groups, public.split_members, public.split_bills,
  public.split_shares, public.split_settlements
from anon;

-- ------------------------------------------------------------- balances ---

-- Per member: paid for bills, their shares, settlements sent and received,
-- and `net`, what the group owes them (below zero: what they owe it).
create view public.split_balances
with (security_invoker = true)
as
select
  m.id as member_id,
  m.group_id,
  m.user_id,
  m.name,
  coalesce(p.paid, 0)::bigint as paid,
  coalesce(s.share, 0)::bigint as share,
  coalesce(o.sent, 0)::bigint as sent,
  coalesce(i.received, 0)::bigint as received,
  (coalesce(p.paid, 0) - coalesce(s.share, 0)
    + coalesce(o.sent, 0) - coalesce(i.received, 0))::bigint as net
from public.split_members m
left join (
  select b.paid_by, sum(b.amount) as paid from public.split_bills b group by b.paid_by
) p on p.paid_by = m.id
left join (
  select x.member_id, sum(x.amount) as share from public.split_shares x group by x.member_id
) s on s.member_id = m.id
left join (
  select t.from_member, sum(t.amount) as sent from public.split_settlements t group by t.from_member
) o on o.from_member = m.id
left join (
  select t.to_member, sum(t.amount) as received from public.split_settlements t group by t.to_member
) i on i.to_member = m.id;

comment on view public.split_balances is
  'Per group member: paid, share, settlements sent and received, and net (owed to them; below zero, owed by them).';

grant select on public.split_balances to authenticated;
revoke all on public.split_balances from anon;

-- -------------------------------------------------------------- helpers ---

-- The caller's member row in a group, or an error.
create function public.split_me(p_group uuid)
returns public.split_members
language plpgsql
stable
set search_path = ''
as $$
declare
  v_me public.split_members;
begin
  select * into v_me from public.split_members
  where group_id = p_group and user_id = (select auth.uid());
  if not found then
    raise exception 'not a member of this group' using errcode = '42501';
  end if;
  return v_me;
end;
$$;

-- A member of the group, or an error.
create function public.split_member_of(p_group uuid, p_member uuid)
returns public.split_members
language plpgsql
stable
set search_path = ''
as $$
declare
  v_member public.split_members;
begin
  select * into v_member from public.split_members
  where id = p_member and group_id = p_group;
  if not found then
    raise exception 'member % is not in this group', p_member using errcode = '22023';
  end if;
  return v_member;
end;
$$;

-- Posting to the caller's own accounts needs the group's money to be in the
-- caller's currency, and an open account of theirs.
create function public.split_check_posting(p_group public.split_groups, p_account uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.currency_code = p_group.currency_code
      and p.decimal_places = p_group.decimal_places
  ) then
    raise exception 'this group is in another currency' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.accounts a
    where a.id = p_account and a.user_id = (select auth.uid()) and not a.archived
  ) then
    raise exception 'account not found' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.split_me(uuid) from public, anon, authenticated;
revoke all on function public.split_member_of(uuid, uuid) from public, anon, authenticated;
revoke all on function public.split_check_posting(public.split_groups, uuid) from public, anon, authenticated;

-- --------------------------------------------------------------- groups ---

-- A group in the caller's currency, with them in it under p_my_name, and
-- the names they typed as members who do not use Paisa (yet).
create function public.create_split_group(
  p_name text,
  p_my_name text,
  p_names text[] default '{}'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_group uuid;
  v_name text;
begin
  if v_user is null then
    raise exception 'create_split_group() needs an authenticated user' using errcode = '42501';
  end if;
  if coalesce(array_length(p_names, 1), 0) > 49 then
    raise exception 'a group has at most 50 people' using errcode = '22023';
  end if;

  insert into public.split_groups (user_id, name, currency_code, decimal_places)
  select v_user, btrim(p_name), p.currency_code, p.decimal_places
  from public.profiles p where p.id = v_user
  returning id into v_group;

  if v_group is null then
    raise exception 'no profile' using errcode = '22023';
  end if;

  insert into public.split_members (group_id, user_id, name)
  values (v_group, v_user, btrim(p_my_name));

  foreach v_name in array coalesce(p_names, '{}') loop
    insert into public.split_members (group_id, name) values (v_group, btrim(v_name));
  end loop;

  return v_group;
end;
$$;

create function public.rename_split_group(p_group uuid, p_name text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.split_groups set name = btrim(p_name)
  where id = p_group and user_id = (select auth.uid());
  if not found then
    raise exception 'only the person who made the group can rename it' using errcode = '42501';
  end if;
end;
$$;

-- Deleting a group takes its bills with it. What they posted to anyone's
-- own accounts stays: that money really moved.
create function public.delete_split_group(p_group uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from public.split_groups
  where id = p_group and user_id = (select auth.uid());
  if not found then
    raise exception 'only the person who made the group can delete it' using errcode = '42501';
  end if;
end;
$$;

-- A new invite link; the old one stops working.
create function public.renew_split_invite(p_group uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_token text;
begin
  update public.split_groups
  set invite_token = encode(extensions.gen_random_bytes(16), 'hex')
  where id = p_group and user_id = (select auth.uid())
  returning invite_token into v_token;
  if v_token is null then
    raise exception 'only the person who made the group can renew its link' using errcode = '42501';
  end if;
  return v_token;
end;
$$;

-- -------------------------------------------------------------- members ---

-- Any member may add a name.
create function public.add_split_member(p_group uuid, p_name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.split_me(p_group);
  if (select count(*) from public.split_members where group_id = p_group) >= 50 then
    raise exception 'a group has at most 50 people' using errcode = '22023';
  end if;
  insert into public.split_members (group_id, name)
  values (p_group, btrim(p_name))
  returning id into v_id;
  return v_id;
end;
$$;

-- A name can be changed by any member; a Paisa user's only by themselves.
create function public.rename_split_member(p_member uuid, p_name text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member public.split_members;
begin
  select * into v_member from public.split_members where id = p_member;
  if not found then
    raise exception 'member not found' using errcode = '22023';
  end if;
  perform public.split_me(v_member.group_id);
  if v_member.user_id is not null and v_member.user_id <> (select auth.uid()) then
    raise exception 'only they can change their own name' using errcode = '42501';
  end if;
  update public.split_members set name = btrim(p_name) where id = p_member;
end;
$$;

-- Removes a name nobody's bills or settlements mention. A member with
-- history stays: their share is part of the sums.
create function public.remove_split_member(p_member uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member public.split_members;
begin
  select * into v_member from public.split_members where id = p_member;
  if not found then
    raise exception 'member not found' using errcode = '22023';
  end if;
  perform public.split_me(v_member.group_id);
  if v_member.user_id is not null then
    raise exception 'a member who uses Paisa leaves by themselves' using errcode = '42501';
  end if;
  if exists (select 1 from public.split_bills where paid_by = p_member)
    or exists (select 1 from public.split_shares where member_id = p_member)
    or exists (select 1 from public.split_settlements
               where from_member = p_member or to_member = p_member) then
    raise exception 'has bills in this group' using errcode = '23503';
  end if;
  delete from public.split_members where id = p_member;
end;
$$;

-- Leaving keeps your name and history in the group, for everybody's sums,
-- and stops you seeing it. The person who made it deletes it instead.
create function public.leave_split_group(p_group uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me public.split_members := public.split_me(p_group);
begin
  if exists (select 1 from public.split_groups
             where id = p_group and user_id = (select auth.uid())) then
    raise exception 'the person who made a group deletes it rather than leaving' using errcode = '42501';
  end if;
  update public.split_members set user_id = null where id = v_me.id;
end;
$$;

-- --------------------------------------------------------------- invite ---

-- What the invite link shows before joining: the group, who is in it, and
-- the names that nobody has claimed yet. Anyone signed in with the token
-- may read this much, and no more.
create function public.split_invite(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group public.split_groups;
begin
  select * into v_group from public.split_groups where invite_token = p_token;
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'group_id', v_group.id,
    'name', v_group.name,
    'member', exists (
      select 1 from public.split_members
      where group_id = v_group.id and user_id = (select auth.uid())
    ),
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.name, 'open', m.user_id is null
      ) order by m.created_at, m.id), '[]')
      from public.split_members m where m.group_id = v_group.id
    )
  );
end;
$$;

-- Joins through the link: as one of the unclaimed names (p_member), or as a
-- new member called p_name.
create function public.join_split_group(
  p_token text,
  p_member uuid default null,
  p_name text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_group public.split_groups;
begin
  if v_user is null then
    raise exception 'join_split_group() needs an authenticated user' using errcode = '42501';
  end if;

  select * into v_group from public.split_groups where invite_token = p_token for update;
  if not found then
    raise exception 'this invite link no longer works' using errcode = '22023';
  end if;

  if exists (select 1 from public.split_members
             where group_id = v_group.id and user_id = v_user) then
    return v_group.id;
  end if;

  if p_member is not null then
    update public.split_members set user_id = v_user
    where id = p_member and group_id = v_group.id and user_id is null;
    if not found then
      raise exception 'somebody has already taken that name' using errcode = '22023';
    end if;
  else
    if (select count(*) from public.split_members where group_id = v_group.id) >= 50 then
      raise exception 'a group has at most 50 people' using errcode = '22023';
    end if;
    insert into public.split_members (group_id, user_id, name)
    values (v_group.id, v_user, btrim(coalesce(p_name, '')));
  end if;

  return v_group.id;
end;
$$;

-- ---------------------------------------------------------------- bills ---

-- A bill. p_shares is [{member_id, amount}]: with p_split 'equal' the
-- amounts are ignored and the bill is divided between the members listed,
-- the odd paise going to the first ones; with 'exact' they must add up.
--
-- With p_account_id, the caller paid it and wants it in their own records:
-- their share is an expense in p_category_id, the rest is lent from the
-- account. At p_occurred_at, which the app sets to the local day.
create function public.add_split_bill(
  p_group uuid,
  p_note text,
  p_amount bigint,
  p_spent_on date,
  p_paid_by uuid,
  p_split text,
  p_shares jsonb,
  p_account_id uuid default null,
  p_category_id uuid default null,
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
  v_group public.split_groups;
  v_me public.split_members;
  v_payer public.split_members;
  v_bill uuid;
  v_count integer;
  v_total bigint;
  v_mine bigint;
  v_expense uuid;
  v_lent uuid;
begin
  select * into v_group from public.split_groups where id = p_group;
  if not found then
    raise exception 'group not found' using errcode = '22023';
  end if;
  v_me := public.split_me(p_group);
  v_payer := public.split_member_of(p_group, p_paid_by);

  if p_amount is null or p_amount <= 0 then
    raise exception 'an amount has to be more than zero' using errcode = '22023';
  end if;
  if p_split not in ('equal', 'exact') then
    raise exception 'split is equal or exact' using errcode = '22023';
  end if;
  if jsonb_typeof(p_shares) is distinct from 'array' then
    raise exception 'shares must be a list' using errcode = '22023';
  end if;

  create temp table split_input (
    pos integer, member_id uuid, amount bigint
  ) on commit drop;

  insert into split_input
  select e.pos::integer, (e.value ->> 'member_id')::uuid,
         nullif(e.value ->> 'amount', '')::bigint
  from jsonb_array_elements(p_shares) with ordinality as e(value, pos);

  select count(*), count(distinct member_id) into v_count, v_total from split_input;
  if v_count = 0 then
    raise exception 'a bill is split between at least one person' using errcode = '22023';
  end if;
  if v_total <> v_count then
    raise exception 'a person is listed twice' using errcode = '22023';
  end if;
  if exists (
    select 1 from split_input i
    left join public.split_members m on m.id = i.member_id and m.group_id = p_group
    where m.id is null
  ) then
    raise exception 'a share is for somebody outside this group' using errcode = '22023';
  end if;

  if p_split = 'equal' then
    -- The where is for the API's safeupdate guard, which refuses an
    -- update without one even on a temp table.
    update split_input i
    set amount = p_amount / v_count
      + case when i.pos <= (p_amount % v_count) then 1 else 0 end
    where i.member_id is not null;
  else
    if exists (select 1 from split_input where amount is null or amount < 0) then
      raise exception 'each share is zero or more' using errcode = '22023';
    end if;
    select sum(amount) into v_total from split_input;
    if v_total <> p_amount then
      raise exception 'the shares add up to %, not %', v_total, p_amount using errcode = '22023';
    end if;
  end if;

  insert into public.split_bills (group_id, user_id, paid_by, amount, note, spent_on, split)
  values (p_group, v_user, p_paid_by, p_amount, btrim(p_note), p_spent_on, p_split)
  returning id into v_bill;

  insert into public.split_shares (bill_id, member_id, amount)
  select v_bill, member_id, amount from split_input;

  if p_account_id is not null then
    if v_payer.id <> v_me.id then
      raise exception 'only a bill you paid goes in your accounts' using errcode = '22023';
    end if;
    perform public.split_check_posting(v_group, p_account_id);

    select coalesce(sum(amount), 0) into v_mine from split_input where member_id = v_me.id;

    if v_mine > 0 then
      if p_category_id is null then
        raise exception 'pick a category for your share' using errcode = '22023';
      end if;
      insert into public.transactions (
        user_id, type, amount, account_id, category_id, note, occurred_at
      )
      values (
        v_user, 'expense', v_mine, p_account_id, p_category_id,
        left(btrim(p_note) || ' · ' || v_group.name, 200),
        coalesce(p_occurred_at, now())
      )
      returning id into v_expense;
    end if;

    if p_amount - v_mine > 0 then
      insert into public.debt_movements (user_id, kind, amount, account_id, occurred_at, note)
      values (
        v_user, 'lent', p_amount - v_mine, p_account_id, coalesce(p_occurred_at, now()),
        left('Others'' share of ' || btrim(p_note) || ' · ' || v_group.name, 200)
      )
      returning id into v_lent;
    end if;

    update public.split_bills set expense_id = v_expense, lent_id = v_lent where id = v_bill;
  end if;

  drop table split_input;
  return v_bill;
end;
$$;

-- Deleting a bill is for whoever added it, and takes back what it posted to
-- their accounts.
create function public.delete_split_bill(p_bill uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_bill public.split_bills;
begin
  select * into v_bill from public.split_bills where id = p_bill for update;
  if not found then
    raise exception 'bill not found' using errcode = '22023';
  end if;
  perform public.split_me(v_bill.group_id);
  if v_bill.user_id is distinct from (select auth.uid()) then
    raise exception 'only the person who added a bill can delete it' using errcode = '42501';
  end if;

  delete from public.split_bills where id = p_bill;
  delete from public.transactions
  where id = v_bill.expense_id and user_id = (select auth.uid());
  delete from public.debt_movements
  where id = v_bill.lent_id and user_id = (select auth.uid());
end;
$$;

-- ---------------------------------------------------------- settling up ---

-- One member paid another. With p_account_id the caller is one of the two
-- and it goes in their records: paid to them is money got back; paid by
-- them is an expense in p_category_id, their share of what the other paid.
create function public.settle_split(
  p_group uuid,
  p_from uuid,
  p_to uuid,
  p_amount bigint,
  p_settled_on date,
  p_account_id uuid default null,
  p_category_id uuid default null,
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
  v_group public.split_groups;
  v_me public.split_members;
  v_from public.split_members;
  v_to public.split_members;
  v_id uuid;
  v_expense uuid;
  v_got_back uuid;
begin
  select * into v_group from public.split_groups where id = p_group;
  if not found then
    raise exception 'group not found' using errcode = '22023';
  end if;
  v_me := public.split_me(p_group);
  v_from := public.split_member_of(p_group, p_from);
  v_to := public.split_member_of(p_group, p_to);

  if p_amount is null or p_amount <= 0 then
    raise exception 'an amount has to be more than zero' using errcode = '22023';
  end if;
  if p_from = p_to then
    raise exception 'settling up is between two people' using errcode = '22023';
  end if;

  if p_account_id is not null then
    perform public.split_check_posting(v_group, p_account_id);
    if v_to.id = v_me.id then
      insert into public.debt_movements (user_id, kind, amount, account_id, occurred_at, note)
      values (
        v_user, 'got_back', p_amount, p_account_id, coalesce(p_occurred_at, now()),
        left('From ' || v_from.name || ' · ' || v_group.name, 200)
      )
      returning id into v_got_back;
    elsif v_from.id = v_me.id then
      if p_category_id is null then
        raise exception 'pick a category for what you paid' using errcode = '22023';
      end if;
      insert into public.transactions (
        user_id, type, amount, account_id, category_id, note, occurred_at
      )
      values (
        v_user, 'expense', p_amount, p_account_id, p_category_id,
        left('To ' || v_to.name || ' · ' || v_group.name, 200),
        coalesce(p_occurred_at, now())
      )
      returning id into v_expense;
    else
      raise exception 'only money you paid or got goes in your accounts' using errcode = '22023';
    end if;
  end if;

  insert into public.split_settlements (
    group_id, user_id, from_member, to_member, amount, settled_on, expense_id, got_back_id
  )
  values (p_group, v_user, p_from, p_to, p_amount, p_settled_on, v_expense, v_got_back)
  returning id into v_id;

  return v_id;
end;
$$;

create function public.delete_split_settlement(p_settlement uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.split_settlements;
begin
  select * into v_row from public.split_settlements where id = p_settlement for update;
  if not found then
    raise exception 'settlement not found' using errcode = '22023';
  end if;
  perform public.split_me(v_row.group_id);
  if v_row.user_id is distinct from (select auth.uid()) then
    raise exception 'only the person who recorded it can delete it' using errcode = '42501';
  end if;

  delete from public.split_settlements where id = p_settlement;
  delete from public.transactions
  where id = v_row.expense_id and user_id = (select auth.uid());
  delete from public.debt_movements
  where id = v_row.got_back_id and user_id = (select auth.uid());
end;
$$;

-- --------------------------------------------------------------- grants ---

do $$
declare
  v_fn text;
begin
  foreach v_fn in array array[
    'create_split_group(text, text, text[])',
    'rename_split_group(uuid, text)',
    'delete_split_group(uuid)',
    'renew_split_invite(uuid)',
    'add_split_member(uuid, text)',
    'rename_split_member(uuid, text)',
    'remove_split_member(uuid)',
    'leave_split_group(uuid)',
    'split_invite(text)',
    'join_split_group(text, uuid, text)',
    'add_split_bill(uuid, text, bigint, date, uuid, text, jsonb, uuid, uuid, timestamptz)',
    'delete_split_bill(uuid)',
    'settle_split(uuid, uuid, uuid, bigint, date, uuid, uuid, timestamptz)',
    'delete_split_settlement(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', v_fn);
    execute format('grant execute on function public.%s to authenticated', v_fn);
  end loop;
end;
$$;
