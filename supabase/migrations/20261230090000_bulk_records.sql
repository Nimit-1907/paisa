-- Paisa: records deleted and put back whole, one or many at a time.
--
-- Undo used to rebuild a deleted record from what the list had loaded, and
-- the list does not carry everything (a payee, tags), so an undone record
-- came back with less than it went with. delete_transactions() hands back
-- the rows exactly as they were, tags included, and restore_transactions()
-- puts that back. Selecting several records on Records deletes them all
-- in one call, with one Undo.

create function public.delete_transactions(p_ids uuid[])
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_rows jsonb;
begin
  if v_user is null then
    raise exception 'delete_transactions() needs an authenticated user'
      using errcode = '42501';
  end if;
  if cardinality(p_ids) > 500 then
    raise exception 'at most 500 records at a time' using errcode = '22023';
  end if;

  -- Read before the delete: the tags go with it (on delete cascade).
  select coalesce(jsonb_agg(jsonb_build_object(
    'row', to_jsonb(t) - 'user_id',
    'tag_ids', coalesce((
      select jsonb_agg(tt.tag_id) from public.transaction_tags tt
      where tt.transaction_id = t.id
    ), '[]')
  )), '[]')
  into v_rows
  from public.transactions t
  where t.user_id = v_user and t.id = any (p_ids);

  delete from public.transactions t
  where t.user_id = v_user and t.id = any (p_ids);

  return v_rows;
end;
$$;

comment on function public.delete_transactions(uuid[]) is
  'Deletes the caller''s records by id and returns them whole, tags included, for restore_transactions() to undo.';

revoke all on function public.delete_transactions(uuid[]) from public, anon;
grant execute on function public.delete_transactions(uuid[]) to authenticated;

create function public.restore_transactions(p_rows jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_count integer;
begin
  if v_user is null then
    raise exception 'restore_transactions() needs an authenticated user'
      using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array'
    or jsonb_array_length(p_rows) > 500 then
    raise exception 'not a list of deleted records' using errcode = '22023';
  end if;

  insert into public.transactions
  select (jsonb_populate_record(
    null::public.transactions,
    (e -> 'row') || jsonb_build_object('user_id', v_user)
  )).*
  from jsonb_array_elements(p_rows) e
  on conflict do nothing;

  get diagnostics v_count = row_count;

  -- Tags that still exist go back on; one deleted since stays gone.
  insert into public.transaction_tags (transaction_id, tag_id, user_id)
  select (e -> 'row' ->> 'id')::uuid, tag.id::uuid, v_user
  from jsonb_array_elements(p_rows) e
  cross join jsonb_array_elements_text(coalesce(e -> 'tag_ids', '[]')) as tag(id)
  where exists (
    select 1 from public.tags g where g.id = tag.id::uuid and g.user_id = v_user
  )
  and exists (
    select 1 from public.transactions t
    where t.id = (e -> 'row' ->> 'id')::uuid and t.user_id = v_user
  )
  on conflict do nothing;

  return v_count;
end;
$$;

comment on function public.restore_transactions(jsonb) is
  'Puts back records delete_transactions() returned, exactly as they were. Returns how many came back.';

revoke all on function public.restore_transactions(jsonb) from public, anon;
grant execute on function public.restore_transactions(jsonb) to authenticated;

-- Moves records to another account. A transfer moves its From side, and
-- one whose To is that account already stays as it is: a transfer cannot
-- go from an account to itself. The target is an open account; Undo has
-- its own path, return_transactions(). Returns how many moved and how many
-- transfers stayed.
create function public.move_transactions(p_ids uuid[], p_account_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_moved integer;
  v_stayed integer;
begin
  if v_user is null then
    raise exception 'move_transactions() needs an authenticated user'
      using errcode = '42501';
  end if;
  if cardinality(p_ids) > 500 then
    raise exception 'at most 500 records at a time' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.accounts a
    where a.id = p_account_id and a.user_id = v_user
      and not a.archived
  ) then
    raise exception 'no such open account' using errcode = 'P0002';
  end if;

  select count(*) into v_stayed
  from public.transactions t
  where t.user_id = v_user and t.id = any (p_ids)
    and t.to_account_id = p_account_id;

  update public.transactions t
  set account_id = p_account_id
  where t.user_id = v_user
    and t.id = any (p_ids)
    and t.to_account_id is distinct from p_account_id;

  get diagnostics v_moved = row_count;
  return jsonb_build_object('moved', v_moved, 'stayed', v_stayed);
end;
$$;

comment on function public.move_transactions(uuid[], uuid) is
  'Moves the caller''s records to one of their open accounts; a transfer into that account stays. Returns moved and stayed counts.';

revoke all on function public.move_transactions(uuid[], uuid) from public, anon;
grant execute on function public.move_transactions(uuid[], uuid) to authenticated;

-- Undo of a move: each record back to the account it came from, all in one
-- transaction, archived accounts included (it is where they were). Only
-- the caller's records, and only to the caller's accounts.
create function public.return_transactions(p_moves jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_count integer;
begin
  if v_user is null then
    raise exception 'return_transactions() needs an authenticated user'
      using errcode = '42501';
  end if;
  if jsonb_typeof(p_moves) is distinct from 'array'
    or jsonb_array_length(p_moves) > 500 then
    raise exception 'not a list of moves' using errcode = '22023';
  end if;

  update public.transactions t
  set account_id = (m ->> 'account_id')::uuid
  from jsonb_array_elements(p_moves) m
  where t.id = (m ->> 'id')::uuid
    and t.user_id = v_user
    and t.to_account_id is distinct from (m ->> 'account_id')::uuid
    and exists (
      select 1 from public.accounts a
      where a.id = (m ->> 'account_id')::uuid and a.user_id = v_user
    );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.return_transactions(jsonb) is
  'Undo of move_transactions(): each record back to the account it came from, in one transaction.';

revoke all on function public.return_transactions(jsonb) from public, anon;
grant execute on function public.return_transactions(jsonb) to authenticated;
