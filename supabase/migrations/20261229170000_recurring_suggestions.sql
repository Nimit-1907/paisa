-- Paisa: records that look like they repeat, offered as recurring rules.
--
-- Rent, a phone plan, a gym: people add the same record by hand every
-- month without knowing Recurring would do it. This finds them. The
-- database gathers records that look alike; whether their dates keep a
-- rhythm is decided in the app (src/lib/recurring-suggest.ts), where it is
-- unit tested. "Not a repeat" is remembered, so a dismissed one stays gone.

create table public.recurring_suggestion_dismissals (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- type, category, account and the lower-cased label: what groups them.
  key text not null check (char_length(key) <= 400),
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

comment on table public.recurring_suggestion_dismissals is
  'Repeating records the user said are not a repeat, by their grouping key.';

alter table public.recurring_suggestion_dismissals enable row level security;

create policy "recurring_suggestion_dismissals_select_own"
  on public.recurring_suggestion_dismissals for select to authenticated
  using (user_id = (select auth.uid()));
create policy "recurring_suggestion_dismissals_insert_own"
  on public.recurring_suggestion_dismissals for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "recurring_suggestion_dismissals_delete_own"
  on public.recurring_suggestion_dismissals for delete to authenticated
  using (user_id = (select auth.uid()));

-- Groups of three or more alike records from the last 400 days that no
-- rule made, no active rule already covers, and the user has not
-- dismissed. Alike: the same type, category and account, and the same
-- payee, or the same note when there is no payee. A record with neither
-- says too little to group on.
create function public.recurring_candidates()
returns table (
  key text,
  type public.transaction_type,
  category_id uuid,
  account_id uuid,
  label text,
  -- Local days, oldest first, and the amount on each.
  dates date[],
  amounts bigint[]
)
language sql
stable
set search_path = ''
as $$
  with settings as (
    select public.user_timezone() as tz
  ),
  tagged as (
    select
      t.type,
      t.category_id,
      t.account_id,
      t.amount,
      (t.occurred_at at time zone s.tz)::date as on_day,
      t.occurred_at,
      btrim(coalesce(nullif(btrim(t.payee), ''), nullif(btrim(t.note), ''))) as label
    from public.transactions t
    cross join settings s
    -- Only what the rule sheet can pick: open accounts and categories.
    join public.accounts a on a.id = t.account_id and not a.archived
    join public.categories c on c.id = t.category_id and not c.archived
    where t.user_id = (select auth.uid())
      and t.type in ('expense', 'income')
      and t.recurring_rule_id is null
      and t.occurred_at >= now() - interval '400 days'
  ),
  grouped as (
    select
      g.type || ':' || g.category_id || ':' || g.account_id || ':' || lower(g.label) as key,
      g.type,
      g.category_id,
      g.account_id,
      -- The spelling of the latest one.
      (array_agg(g.label order by g.occurred_at desc))[1] as label,
      array_agg(g.on_day order by g.occurred_at) as dates,
      array_agg(g.amount order by g.occurred_at) as amounts
    from tagged g
    where g.label is not null
    group by g.type, g.category_id, g.account_id, lower(g.label)
    having count(*) >= 3
      -- The amount holds within 10%, as suggestRule() also asks: here so
      -- the limit below is spent on bills, not on every shop used thrice.
      and max(g.amount) * 10 <= min(g.amount) * 11
  )
  select c.key, c.type, c.category_id, c.account_id, c.label, c.dates, c.amounts
  from grouped c
  where not exists (
    select 1 from public.recurring_suggestion_dismissals d
    where d.user_id = (select auth.uid()) and d.key = c.key
  )
  and not exists (
    -- Already a rule: the same kind of record from the same place, named
    -- the same or for about the same amount.
    select 1 from public.recurring_rules r
    where r.user_id = (select auth.uid())
      and r.active
      and r.type = c.type
      and r.category_id = c.category_id
      and r.account_id = c.account_id
      and (
        lower(btrim(coalesce(r.note, ''))) = lower(c.label)
        or abs(r.amount - c.amounts[cardinality(c.amounts)]) * 10
          <= c.amounts[cardinality(c.amounts)]
      )
  )
  order by c.dates[cardinality(c.dates)] desc
  limit 200;
$$;

comment on function public.recurring_candidates() is
  'Groups of alike records that may repeat, for the Recurring screen to test for a rhythm.';

revoke all on function public.recurring_candidates() from public, anon;
grant execute on function public.recurring_candidates() to authenticated;
