-- Paisa: search reads the amount, the category and the account.
--
-- Search matched the note and nothing else, so "649", "food" or "hdfc"
-- found nothing unless the word happened to be in a note.
--
-- One function, search_matches(), decides whether a record matches and why,
-- in this order: the exact amount (only when the query reads as a number),
-- the note, the category's name, the name of either account. search_totals()
-- counts and sums straight from it, so the figure above the list can never
-- disagree with the list.
--
-- The candidates are a UNION of five branches, each with an index of its
-- own: the amount (a new (user_id, amount) index), the note (the trigram
-- index), the category, the account and the far account of a transfer, the
-- last three found from the categories and accounts whose names match,
-- looked up once per search. A search reads the rows that match, not the
-- user's whole history. The reason is worked out only for those rows.
--
-- `p_pattern` arrives escaped by the caller (src/lib/queries/transactions.ts)
-- so a typed % or _ is literal. Everything runs as the caller, under RLS.

create index transactions_user_amount_idx
  on public.transactions (user_id, amount);

create function public.search_matches(
  p_pattern text,
  p_amount bigint default null,
  -- Null means every match: search_totals() reads them all.
  p_limit integer default 101
)
returns table (
  id uuid,
  reason text,
  occurred_at timestamptz,
  type public.transaction_type,
  amount bigint
)
language sql
stable
set search_path = ''
as $$
  with named_categories as (
    select c.id
    from public.categories c
    where c.user_id = (select auth.uid())
      and c.name ilike '%' || p_pattern || '%'
  ),
  named_accounts as (
    select a.id
    from public.accounts a
    where a.user_id = (select auth.uid())
      and a.name ilike '%' || p_pattern || '%'
  ),
  candidates as (
    select t.id from public.transactions t
    where p_amount is not null
      and t.user_id = (select auth.uid()) and t.amount = p_amount
    union
    select t.id from public.transactions t
    where t.user_id = (select auth.uid())
      and t.note ilike '%' || p_pattern || '%'
    union
    select t.id from public.transactions t
    join named_categories nc on nc.id = t.category_id
    where t.user_id = (select auth.uid())
    union
    select t.id from public.transactions t
    join named_accounts na on na.id = t.account_id
    where t.user_id = (select auth.uid())
    union
    select t.id from public.transactions t
    join named_accounts na on na.id = t.to_account_id
    where t.user_id = (select auth.uid())
  )
  select
    t.id,
    case
      when p_amount is not null and t.amount = p_amount then 'amount'
      when t.note ilike '%' || p_pattern || '%' then 'note'
      when t.category_id in (select nc.id from named_categories nc) then 'category'
      else 'account'
    end as reason,
    t.occurred_at,
    t.type,
    t.amount
  from candidates c
  join public.transactions t on t.id = c.id
  order by t.occurred_at desc, t.id desc
  limit case when p_limit is null then null else greatest(1, least(p_limit, 501)) end;
$$;

comment on function public.search_matches(text, bigint, integer) is
  'The newest records matching a search (amount, note, category or account), each with why it matched.';

revoke all on function public.search_matches(text, bigint, integer) from public;
grant execute on function public.search_matches(text, bigint, integer) to authenticated;

-- Same name, one more argument. The old one-argument form is dropped rather
-- than kept beside it: two overloads where one has a default are ambiguous
-- to PostgREST.
drop function public.search_totals(text);

create function public.search_totals(
  p_pattern text,
  p_amount bigint default null
)
returns table (
  match_count integer,
  income bigint,
  expense bigint
)
language sql
stable
set search_path = ''
as $$
  select
    count(*)::integer as match_count,
    coalesce(sum(m.amount) filter (where m.type = 'income'), 0)::bigint,
    coalesce(sum(m.amount) filter (where m.type = 'expense'), 0)::bigint
  from public.search_matches(p_pattern, p_amount, null) m;
$$;

comment on function public.search_totals(text, bigint) is
  'How many records match a search, and what they come to, over every match.';

revoke all on function public.search_totals(text, bigint) from public;
grant execute on function public.search_totals(text, bigint) to authenticated;
