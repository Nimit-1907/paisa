-- Paisa: resuming a paused recurring rule picks up from today.
--
-- Resume used to flip `active` back on and nothing else. `next_run_on` stayed
-- where the pause found it, so the next run of process_due_recurring() caught
-- up every occurrence that fell during the pause: pausing a ₹1,500 gym for
-- three months and resuming it posted ₹4,500 the same day.
--
-- A trigger rather than a line in the server action, so every way a rule can
-- be resumed (the action today, a nightly job later) behaves the same. It
-- moves the date only on the paused → active edge: an active rule edited to a
-- past date is a deliberate catch-up, exactly like creating one with a past
-- first date, and keeps the date it was given.
--
-- The date becomes today, not the next occurrence: process_due_recurring()
-- already snaps next_run_on onto the schedule with recurrence_after(), so a
-- payment due today is still taken, and one due on the 5th waits for the 5th.
-- Investments do the same thing in setInvestmentPaused().

create or replace function public.recurring_rules_resume_from_today()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_today date;
begin
  -- The rule owner's day, read from their profile rather than auth.uid(), so
  -- a job running without a session gets the same answer.
  select (now() at time zone coalesce(p.timezone, 'Asia/Kolkata'))::date
    into v_today
    from public.profiles p
   where p.id = new.user_id;

  v_today := coalesce(v_today, (now() at time zone 'Asia/Kolkata')::date);

  if new.next_run_on < v_today then
    new.next_run_on := v_today;
  end if;

  return new;
end;
$$;

comment on function public.recurring_rules_resume_from_today() is
  'On resume, moves a past next_run_on up to the owner''s today so the paused occurrences are not posted.';

create trigger recurring_rules_resume_from_today
  before update of active on public.recurring_rules
  for each row
  when (old.active is false and new.active is true)
  execute function public.recurring_rules_resume_from_today();
