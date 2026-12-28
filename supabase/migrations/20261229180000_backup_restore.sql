-- Paisa: a whole backup, and a restore that only ever adds.
--
-- backup_data() is everything the user owns, as one JSON document.
-- restore_backup() puts back what is missing from it, in one transaction:
-- a row already here, by id or by a unique name, is left exactly as it is,
-- and nothing is ever deleted. A restore into a fresh account matches the
-- backup's "Food" to the "Food" signup made, rather than failing on it.
-- Accounts are the exception: see step 1.

-- The tables a backup holds, parents before children: restore inserts in
-- this order, so every reference points at a row already there.
create function public.backup_tables()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'accounts', 'categories', 'investment_goals', 'people', 'tags',
    'recurring_rules', 'transactions', 'transaction_tags', 'budgets',
    'month_budgets', 'debt_movements', 'investments', 'investment_entries',
    'recurring_suggestion_dismissals'
  ];
$$;

-- --------------------------------------------------------------- backup ---

create function public.backup_data()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_tables jsonb := '{}';
  v_table text;
  v_rows jsonb;
begin
  if v_user is null then
    raise exception 'backup_data() needs an authenticated user'
      using errcode = '42501';
  end if;

  foreach v_table in array public.backup_tables() loop
    -- Without user_id: a restore writes the restoring user's own.
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(r) - ''user_id''), ''[]'')
       from public.%I r where r.user_id = $1',
      v_table
    ) into v_rows using v_user;
    v_tables := v_tables || jsonb_build_object(v_table, v_rows);
  end loop;

  return jsonb_build_object(
    'app', 'paisa',
    'version', 1,
    'exported_at', now(),
    'currency', (
      select jsonb_build_object('code', p.currency_code, 'decimals', p.decimal_places)
      from public.profiles p where p.id = v_user
    ),
    'tables', v_tables
  );
end;
$$;

comment on function public.backup_data() is
  'Everything the user owns, as one JSON document: the Backup download.';

revoke all on function public.backup_data() from public, anon;
grant execute on function public.backup_data() to authenticated;

-- -------------------------------------------------------------- restore ---

-- Which of these ids another user's row already has in a table. Security
-- definer because row level security hides those rows; it says only that
-- the id is taken, so the restore can give its own row a fresh one.
create function public.backup_ids_taken(p_table text, p_ids uuid[])
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'backup_ids_taken() needs an authenticated user'
      using errcode = '42501';
  end if;
  if not p_table = any (public.backup_tables())
    or p_table in ('transaction_tags', 'recurring_suggestion_dismissals') then
    raise exception 'not a backup table with ids: %', p_table
      using errcode = '22023';
  end if;
  return query execute format(
    'select id from public.%I where id = any ($1) and user_id <> $2',
    p_table
  ) using p_ids, (select auth.uid());
end;
$$;

revoke all on function public.backup_ids_taken(text, uuid[]) from public, anon;
-- restore_backup() runs as the user and calls it. It answers only whether
-- given ids exist, and a random uuid is not guessed.
grant execute on function public.backup_ids_taken(text, uuid[]) to authenticated;

-- Rows with their reference columns, and their own id, rewritten through a
-- map of old id to new.
create function public.backup_remap(p_rows jsonb, p_cols text[], p_map jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    e || coalesce((
      select jsonb_object_agg(c, p_map -> (e ->> c))
      from unnest(p_cols) as c
      where e ->> c is not null and p_map ? (e ->> c)
    ), '{}')
  ), '[]')
  from jsonb_array_elements(coalesce(p_rows, '[]')) as e;
$$;

create function public.restore_backup(p_backup jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_tables jsonb := p_backup -> 'tables';
  v_map jsonb := '{}';
  v_counts jsonb := '{}';
  v_table text;
  v_rows jsonb;
  v_row jsonb;
  v_existing uuid;
  v_inserted integer;
  v_refs constant jsonb := jsonb_build_object(
    'accounts', jsonb_build_array('id'),
    'categories', jsonb_build_array('id'),
    'investment_goals', jsonb_build_array('id'),
    'people', jsonb_build_array('id'),
    'tags', jsonb_build_array('id'),
    'recurring_rules', jsonb_build_array('id', 'account_id', 'to_account_id', 'category_id'),
    'transactions', jsonb_build_array('id', 'account_id', 'to_account_id', 'category_id', 'recurring_rule_id'),
    'transaction_tags', jsonb_build_array('transaction_id', 'tag_id'),
    'budgets', jsonb_build_array('id', 'category_id'),
    'month_budgets', jsonb_build_array('id'),
    'debt_movements', jsonb_build_array('id', 'person_id', 'account_id'),
    'investments', jsonb_build_array('id', 'goal_id', 'account_id'),
    'investment_entries', jsonb_build_array('id', 'investment_id', 'account_id'),
    'recurring_suggestion_dismissals', jsonb_build_array()
  );
begin
  if v_user is null then
    raise exception 'restore_backup() needs an authenticated user'
      using errcode = '42501';
  end if;

  if p_backup ->> 'app' is distinct from 'paisa'
    or (p_backup ->> 'version') is distinct from '1'
    or jsonb_typeof(v_tables) is distinct from 'object' then
    raise exception 'not a Paisa backup' using errcode = '22023';
  end if;

  -- Amounts are minor units of the backup's currency.
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user
      and p.currency_code = p_backup -> 'currency' ->> 'code'
      and p.decimal_places = (p_backup -> 'currency' ->> 'decimals')::integer
  ) then
    raise exception 'backup is in another currency' using errcode = '22023';
  end if;

  -- 1. The same thing under another id: what signup made, or a name used
  --    since. Its references point at the one already here. Not accounts:
  --    an account has an opening balance of its own, and pointing the
  --    backup's "Cash" at signup's would lose the backup's and leave a
  --    balance quietly wrong. A second, empty "Cash" is plain to see and
  --    archive.
  for v_row in select e from jsonb_array_elements(coalesce(v_tables -> 'categories', '[]')) e loop
    if not exists (select 1 from public.categories c where c.id = (v_row ->> 'id')::uuid) then
      select c.id into v_existing from public.categories c
      where c.user_id = v_user and c.kind::text = v_row ->> 'kind'
        and lower(btrim(c.name)) = lower(btrim(v_row ->> 'name'));
      if found then v_map := v_map || jsonb_build_object(v_row ->> 'id', v_existing); end if;
    end if;
  end loop;

  foreach v_table in array array['investment_goals', 'people', 'tags'] loop
    for v_row in select e from jsonb_array_elements(coalesce(v_tables -> v_table, '[]')) e loop
      execute format(
        'select x.id from public.%I x
         where x.user_id = $1 and x.id <> $2
           and lower(btrim(x.name)) = lower(btrim($3))
           and not exists (select 1 from public.%I y where y.id = $2)',
        v_table, v_table
      ) into v_existing using v_user, (v_row ->> 'id')::uuid, v_row ->> 'name';
      if v_existing is not null then
        v_map := v_map || jsonb_build_object(v_row ->> 'id', v_existing);
      end if;
    end loop;
  end loop;

  -- 2. An id another user's row has: this one gets its own, derived from
  --    the user and the old id rather than random, so restoring the same
  --    file again lands on the same ids and adds nothing twice.
  foreach v_table in array public.backup_tables() loop
    continue when v_table in ('transaction_tags', 'recurring_suggestion_dismissals');
    select coalesce(
      jsonb_object_agg(t.id, md5(v_user::text || ':' || t.id::text)::uuid),
      '{}'
    )
      into v_rows
    from public.backup_ids_taken(
      v_table,
      array(
        select (e ->> 'id')::uuid
        from jsonb_array_elements(coalesce(v_tables -> v_table, '[]')) e
        where not v_map ? (e ->> 'id')
      )
    ) as t(id);
    v_map := v_map || v_rows;

    -- An earlier restore already moved it to its derived id: the original
    -- may be free again (its owner deleted it), but this is the same row,
    -- and must not come in a second time beside that one.
    execute format(
      'select coalesce(jsonb_object_agg(e ->> ''id'', x.id), ''{}'')
       from jsonb_array_elements($1) e
       join public.%I x
         on x.id = md5($2::text || '':'' || (e ->> ''id''))::uuid
        and x.user_id = $2
       where not $3 ? (e ->> ''id'')',
      v_table
    ) into v_rows using coalesce(v_tables -> v_table, '[]'), v_user, v_map;
    v_map := v_map || v_rows;
  end loop;

  -- 3. Everything put back that is not here, parents first. Matched rows
  --    now carry the id already here, and are skipped like any other.
  perform set_config('paisa.restoring', 'on', true);

  foreach v_table in array public.backup_tables() loop
    v_rows := public.backup_remap(
      v_tables -> v_table,
      array(select jsonb_array_elements_text(v_refs -> v_table)),
      v_map
    );

    execute format(
      'insert into public.%I
       select (jsonb_populate_record(null::public.%I,
                e || jsonb_build_object(''user_id'', $1))).*
       from jsonb_array_elements($2) e
       on conflict do nothing',
      v_table, v_table
    ) using v_user, v_rows;

    get diagnostics v_inserted = row_count;
    v_counts := v_counts || jsonb_build_object(v_table, v_inserted);
  end loop;

  perform set_config('paisa.restoring', 'off', true);

  return v_counts;
end;
$$;

comment on function public.restore_backup(jsonb) is
  'Adds what a Paisa backup has and this account does not, in one transaction. Never overwrites or deletes. Returns how many rows each table gained.';

revoke all on function public.restore_backup(jsonb) from public, anon;
grant execute on function public.restore_backup(jsonb) to authenticated;

-- An entry restored as it was: its empty account stays empty, rather than
-- taking the investment's, which would move a balance the backup did not.
create or replace function public.check_investment_entry_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_account uuid;
begin
  select i.account_id into v_account
  from public.investments i
  where i.id = new.investment_id and i.user_id = new.user_id;

  if not found then
    raise exception 'investment % does not belong to user %',
      new.investment_id, new.user_id
      using errcode = '42501';
  end if;

  if tg_op = 'INSERT' and new.account_id is null
    and coalesce(current_setting('paisa.restoring', true), 'off') <> 'on' then
    new.account_id := v_account;
  end if;

  perform public.check_account_owner(new.user_id, new.account_id);

  return new;
end;
$$;
