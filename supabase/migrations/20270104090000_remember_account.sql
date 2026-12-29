/*
 * Which account a card's last digits belong to, learnt from a receipt.
 *
 * The same memory approving a bank SMS fills (sms_account_hints), so a card
 * sorted out in one is known in the other. That table takes no direct
 * writes, so this checks the account is the caller's own and writes the one
 * row.
 */
create function public.remember_account(p_last4 text, p_account_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'remember_account() needs an authenticated user' using errcode = '42501';
  end if;
  if p_last4 is null or p_last4 !~ '^[0-9]{4}$' then
    raise exception 'not the last four digits' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.accounts where id = p_account_id and user_id = v_user
  ) then
    raise exception 'no such account' using errcode = '22023';
  end if;

  insert into public.sms_account_hints (user_id, last4, account_id)
  values (v_user, p_last4, p_account_id)
  on conflict (user_id, last4) do update
    set account_id = excluded.account_id, updated_at = now();
end;
$$;

comment on function public.remember_account(text, uuid) is
  'Remembers which of the caller''s accounts a card or bank account''s last four digits are.';

revoke all on function public.remember_account(text, uuid) from public, anon;
grant execute on function public.remember_account(text, uuid) to authenticated;
