-- Paisa: recurring records and instalments post on their own.
--
-- Until now the generator ran only when the app was opened: the first page
-- of a user's day called process_due_recurring() and process_due_investments().
-- Rent due on the 3rd appeared on the 3rd only if the app was opened on the
-- 3rd; otherwise balances were wrong until it was.
--
-- run_scheduled_posting() runs both functions for every user who has
-- something due, as that user. It sets request.jwt.claims for the length of
-- the transaction, which is what auth.uid() reads, so the rules, the user's
-- own time zone, RLS-shaped ownership checks and the one-per-day indexes all
-- behave exactly as they do on a page load. Users are handled one at a time,
-- and each generator runs in its own subtransaction, so one bad rule or
-- schedule cannot undo anything else that was posted.
--
-- pg_cron runs it every hour at five past: every user's day starts within an
-- hour of their own midnight, whatever their time zone, and a user with
-- nothing due costs one index probe. The page-load run stays as it was, so a
-- project without pg_cron loses nothing.

create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.run_scheduled_posting()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_created integer := 0;
begin
  -- Only the scheduler (or a superuser at a psql prompt) runs this: a signed
  -- in user has no business posting other people's records.
  if (select auth.uid()) is not null then
    raise exception 'run_scheduled_posting() is for the scheduler only'
      using errcode = '42501';
  end if;

  for v_user in
    select r.user_id
    from public.recurring_rules r
    join public.profiles p on p.id = r.user_id
    where r.active
      and r.next_run_on <= (now() at time zone coalesce(p.timezone, 'Asia/Kolkata'))::date
    union
    select i.user_id
    from public.investments i
    join public.profiles p on p.id = i.user_id
    where i.status = 'open'
      and not i.paused
      and i.sched_amount is not null
      and i.next_run_on <= (now() at time zone coalesce(p.timezone, 'Asia/Kolkata'))::date
  loop
    perform set_config(
      'request.jwt.claims',
      json_build_object('sub', v_user, 'role', 'authenticated')::text,
      true
    );

    -- Each generator in its own subtransaction: a failing investment
    -- schedule must not undo the rent that was just posted, nor the other
    -- way round. A failure is logged and skipped; the next hour, or the
    -- user's next page load, tries again.
    begin
      v_created := v_created + public.process_due_recurring();
    exception when others then
      raise warning 'scheduled recurring failed for %: %', v_user, sqlerrm;
    end;

    begin
      v_created := v_created + public.process_due_investments();
    exception when others then
      raise warning 'scheduled investments failed for %: %', v_user, sqlerrm;
    end;
  end loop;

  perform set_config('request.jwt.claims', '', true);
  return v_created;
end;
$$;

comment on function public.run_scheduled_posting() is
  'Posts what every user''s recurring rules and investment schedules owe up to their today, as each user. Called hourly by pg_cron.';

revoke all on function public.run_scheduled_posting() from public, anon, authenticated;

-- Re-running the migration replaces the job rather than adding a second.
select cron.unschedule(jobid) from cron.job where jobname = 'paisa-scheduled-posting';
select cron.schedule(
  'paisa-scheduled-posting',
  '5 * * * *',
  'select public.run_scheduled_posting()'
);
