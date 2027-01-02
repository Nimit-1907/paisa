-- Paisa: a UPI ID beside a name in a group, to copy or scan when paying.
--
-- You set your own; anyone in the group sets one for a name only. Everyone
-- in the group can read it. It goes whenever the name changes hands, joining
-- or leaving: an ID typed by somebody else never stands under a person who
-- uses Paisa, and a person's own does not stay behind for others to change.

alter table public.split_members
  add column upi_id text
    check (upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$');

create or replace function public.split_member_joined()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.user_id is distinct from new.user_id then
    new.upi_id := null;
  end if;
  if new.user_id is null then
    new.joined_at := null;
  elsif tg_op = 'INSERT' or old.user_id is distinct from new.user_id then
    new.joined_at := now();
  end if;
  return new;
end;
$$;

-- Null or blank takes it away.
create function public.set_split_upi(p_member uuid, p_upi text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member public.split_members;
begin
  -- Locked, so it cannot change hands between the check and the change.
  select * into v_member from public.split_members where id = p_member for update;
  if not found then
    raise exception 'member not found' using errcode = '22023';
  end if;
  perform public.split_me(v_member.group_id);
  if v_member.user_id is not null and v_member.user_id <> (select auth.uid()) then
    raise exception 'only they can change their own UPI ID' using errcode = '42501';
  end if;
  update public.split_members
  set upi_id = nullif(btrim(coalesce(p_upi, '')), '')
  where id = p_member;
end;
$$;

revoke all on function public.set_split_upi(uuid, text) from public, anon;
grant execute on function public.set_split_upi(uuid, text) to authenticated;
