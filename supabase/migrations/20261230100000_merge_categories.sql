-- Paisa: two categories made one.
--
-- "Eating out" and "Restaurants", or a category that turned out to be the
-- same as another: archiving one left its history split in two, and
-- deleting it was refused while anything used it. merge_categories() moves
-- everything from one into the other and removes the first, in one
-- transaction.

create function public.merge_categories(p_from uuid, p_into uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_from public.categories;
  v_into public.categories;
  v_records integer;
  v_rules integer;
begin
  if v_user is null then
    raise exception 'merge_categories() needs an authenticated user'
      using errcode = '42501';
  end if;
  if p_from = p_into then
    raise exception 'a category cannot be merged into itself'
      using errcode = '22023';
  end if;

  -- Both locked, in a fixed order, so two merges at once cannot deadlock
  -- or each move the other's rows.
  perform 1 from public.categories c
  where c.id in (p_from, p_into) and c.user_id = v_user
  order by c.id
  for update;

  select * into v_from from public.categories c
  where c.id = p_from and c.user_id = v_user;
  select * into v_into from public.categories c
  where c.id = p_into and c.user_id = v_user;

  if v_from.id is null or v_into.id is null then
    raise exception 'no such category' using errcode = 'P0002';
  end if;
  if v_from.kind <> v_into.kind then
    raise exception 'spending and income categories cannot be merged'
      using errcode = '22023';
  end if;
  if v_into.archived then
    raise exception 'cannot merge into an archived category'
      using errcode = '22023';
  end if;

  update public.transactions t set category_id = p_into
  where t.user_id = v_user and t.category_id = p_from;
  get diagnostics v_records = row_count;

  update public.recurring_rules r set category_id = p_into
  where r.user_id = v_user and r.category_id = p_from;
  get diagnostics v_rules = row_count;

  -- A month both had a budget for: one budget, the two added together.
  update public.budgets b set amount = b.amount + f.amount
  from public.budgets f
  where b.user_id = v_user and b.category_id = p_into
    and f.user_id = v_user and f.category_id = p_from
    and f.month = b.month;

  delete from public.budgets f
  where f.user_id = v_user and f.category_id = p_from
    and exists (
      select 1 from public.budgets b
      where b.user_id = v_user and b.category_id = p_into and b.month = f.month
    );

  update public.budgets f set category_id = p_into
  where f.user_id = v_user and f.category_id = p_from;

  delete from public.categories c where c.id = p_from and c.user_id = v_user;

  return jsonb_build_object('records', v_records, 'rules', v_rules);
end;
$$;

comment on function public.merge_categories(uuid, uuid) is
  'Moves every record, rule and budget of one category into another of the same kind, adding same-month budgets together, and removes the first.';

revoke all on function public.merge_categories(uuid, uuid) from public, anon;
grant execute on function public.merge_categories(uuid, uuid) to authenticated;
