/*
 * Notes this person has written before, and where each one went last.
 *
 * Add Record offers earlier notes as you type, and picks the category the
 * same note had last time: "Petrol" is Travel without being told twice.
 *
 * A new function beside note_suggestions rather than a change to it: a
 * function's return columns cannot be changed in place, and dropping the
 * old one would break an app version still running against it.
 *
 * One row per note and type, because the same words can be an expense and
 * an income ("Rent"), and those never share a category.
 */
create or replace function public.note_memory(p_limit integer default 50)
returns table (note text, type public.transaction_type, category_id uuid, used integer)
language sql
stable
set search_path = ''
as $$
  with recent as (
    select
      btrim(t.note) as note,
      t.type,
      t.category_id,
      t.occurred_at,
      t.created_at
    from public.transactions t
    where t.user_id = (select auth.uid())
      and t.note is not null
      and btrim(t.note) <> ''
      and t.occurred_at >= now() - interval '365 days'
  )
  select
    -- The spelling and the category of the most recent one.
    (array_agg(r.note order by r.occurred_at desc, r.created_at desc))[1],
    r.type,
    (array_agg(r.category_id order by r.occurred_at desc, r.created_at desc))[1],
    count(*)::integer
  from recent r
  group by lower(r.note), r.type
  order by count(*) desc, max(r.occurred_at) desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

comment on function public.note_memory(integer) is
  'Distinct notes from the last year with the category each had last, most-used first, for Add Record.';

-- Callable by a signed-in user only. Not SECURITY DEFINER, so row level
-- security applies on top of the auth.uid() filter.
revoke all on function public.note_memory(integer) from public, anon;
grant execute on function public.note_memory(integer) to authenticated;
