-- Paisa: a goal can have a date to reach it by.
--
-- A goal had a target and nothing else, so it could say how far along it
-- was but not whether it would get there in time. With a date, the goal's
-- screen works out what each month needs and says whether what goes in
-- now is enough.

alter table public.investment_goals
  add column target_date date;

comment on column public.investment_goals.target_date is
  'When the goal is meant to be reached. Optional, and only meaningful with a target amount.';
