-- Paisa: the time zone becomes a setting.
--
-- profiles.timezone has decided every day boundary since the first migration
-- (user_timezone(), local_day_range() and every summary read it), but nothing
-- ever wrote it: every account was on India time, so someone in Dubai logging
-- dinner at 11:30 pm saw it filed under tomorrow.
--
-- Two changes. The column refuses a name Postgres does not know, because a
-- bad one would make every summary query raise, and update_settings() takes
-- the zone with the rest of the Settings form.

create or replace function public.profiles_check_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from pg_catalog.pg_timezone_names z where z.name = new.timezone
  ) then
    raise exception 'unknown time zone %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

comment on function public.profiles_check_timezone() is
  'Refuses a profiles.timezone that Postgres cannot use.';

create trigger profiles_check_timezone
  before insert or update of timezone on public.profiles
  for each row execute function public.profiles_check_timezone();

-- The form now carries the zone. A new signature rather than a default on
-- the old one, so a caller that forgets it fails loudly instead of quietly
-- leaving the zone as it was.
drop function public.update_settings(text, smallint, text, text, text, smallint);

create function public.update_settings(
  p_display_name text,
  p_week_start smallint,
  p_theme text,
  p_code text,
  p_symbol text,
  p_decimals smallint,
  p_timezone text
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_rescaled integer := 0;
begin
  if v_user is null then
    raise exception 'update_settings() needs an authenticated user'
      using errcode = '42501';
  end if;

  if p_week_start < 0 or p_week_start > 6 then
    raise exception 'week start must be 0 (Sunday) to 6 (Saturday)'
      using errcode = '22023';
  end if;

  if p_theme not in ('light', 'dark', 'system') then
    raise exception 'unknown theme %', p_theme using errcode = '22023';
  end if;

  -- profiles_check_timezone() refuses an unknown zone; this whole call is one
  -- transaction, so nothing else on the form is saved either.
  update public.profiles pr
  set display_name = p_display_name,
      week_start = p_week_start,
      theme = p_theme,
      timezone = p_timezone
  where pr.id = v_user;

  if not found then
    raise exception 'no profile for this user' using errcode = 'P0002';
  end if;

  v_rescaled := public.change_currency(p_code, p_symbol, p_decimals);

  return v_rescaled;
end;
$$;

comment on function public.update_settings(text, smallint, text, text, text, smallint, text) is
  'Saves the whole settings form, time zone included, in one transaction. Returns how many transactions the currency change rescaled.';

revoke execute on function
  public.update_settings(text, smallint, text, text, text, smallint, text)
  from public, anon;
grant execute on function
  public.update_settings(text, smallint, text, text, text, smallint, text)
  to authenticated;
