-- Paisa: bank SMS, four corrections.
--
--   The same wording is not always the same payment. "Rs.20 debited from
--   A/c XX4821" with no reference can arrive every morning, and only the
--   first was ever kept. Now a message with a reference is one payment for
--   good, and one without repeats only within the hour (a forwarder trying
--   again). A copy too many can be dismissed; a payment dropped cannot be
--   seen at all.
--
--   An approved message stays approved. Its owner could set it back to
--   pending from outside the app and approve it into a second record.
--
--   "Last message arrived" speaks of the phone's forwarding, so a message
--   the owner shares, pastes or tries as a sample no longer counts.
--
--   The daily count reads an index, not every message ever received.
--
-- Same names, same arguments, same answers: the app before this and the app
-- after it both work with it.

drop index public.sms_inbox_body_key;
create index sms_inbox_body_idx on public.sms_inbox (user_id, body_hash);
create index sms_inbox_received_idx on public.sms_inbox (user_id, received_at desc);

drop policy "sms_inbox_update_own" on public.sms_inbox;
create policy "sms_inbox_update_own" on public.sms_inbox
  for update to authenticated
  using (user_id = (select auth.uid()) and status in ('pending', 'dismissed'))
  with check (user_id = (select auth.uid()) and status in ('pending', 'dismissed'));

-- Deciding is all an owner changes by hand; what was read stays as read.
revoke update on public.sms_inbox from authenticated;
grant update (status, decided_at) on public.sms_inbox to authenticated;

create or replace function public.receive_sms(
  p_token text,
  p_body text,
  p_sender text default null,
  p_amount text default null,
  p_direction text default null,
  p_payee text default null,
  p_last4 text default null,
  p_day date default null,
  p_ref text default null
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_decimals integer;
  v_tz text;
  v_amount bigint;
  v_hash text := encode(extensions.digest(btrim(p_body), 'sha256'), 'hex');
  v_repeat boolean;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{40}$' then
    return 'unknown_link';
  end if;

  -- Locked, so two copies posted at once are looked at one after the other.
  select l.user_id into v_user from public.sms_links l
  where l.token = p_token for update;
  if v_user is null then
    return 'unknown_link';
  end if;

  if (select count(*) from public.sms_inbox
      where user_id = v_user and received_at > now() - interval '1 day') >= 300 then
    return 'limit';
  end if;

  v_repeat := exists (
    select 1 from public.sms_inbox i
    where i.user_id = v_user and i.body_hash = v_hash
      and (i.ref is not null or i.received_at > now() - interval '1 hour')
  );

  if not v_repeat then
    select p.decimal_places, p.timezone into v_decimals, v_tz
    from public.profiles p where p.id = v_user;

    if p_amount ~ '^[0-9]{1,12}(\.[0-9]{1,3})?$' then
      v_amount := round(p_amount::numeric * power(10, coalesce(v_decimals, 2)))::bigint;
      if v_amount <= 0 then
        v_amount := null;
      end if;
    end if;

    insert into public.sms_inbox (
      user_id, body, sender, amount, direction, payee, account_last4,
      happened_at, ref, body_hash
    )
    values (
      v_user,
      left(btrim(p_body), 1000),
      nullif(left(btrim(coalesce(p_sender, '')), 60), ''),
      v_amount,
      case when p_direction in ('out', 'in') then p_direction end,
      nullif(left(btrim(coalesce(p_payee, '')), 80), ''),
      case when p_last4 ~ '^[0-9]{3,4}$' then p_last4 end,
      -- A day the SMS names, at local midday; else when it arrived.
      case
        when p_day is not null and p_day between current_date - 60 and current_date + 1
          then (p_day + time '12:00') at time zone coalesce(v_tz, 'Asia/Kolkata')
        else now()
      end,
      nullif(left(btrim(coalesce(p_ref, '')), 40), ''),
      v_hash
    );
  end if;

  -- No session: the phone's forwarding sent it. With one, the owner did.
  if (select auth.uid()) is null then
    update public.sms_links set last_received_at = now() where user_id = v_user;
  end if;

  return case when v_repeat then 'duplicate' else 'added' end;
end;
$$;
