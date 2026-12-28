-- Paisa: a theme nobody chose is empty, not "system".
--
-- The column defaulted to 'system', so a profile could not tell "picked
-- System" from "never picked anything". That mattered once the theme started
-- following you between devices: a choice made before saving existed lives
-- only in one browser, and it should be adopted rather than reset to System,
-- while a deliberate System must win over a stale browser copy.
--
-- Null now means never chosen. Every 'system' that exists today is the
-- default (nothing could tell them apart), so they all become null; a
-- browser with no choice of its own follows the device either way.

alter table public.profiles
  alter column theme drop not null,
  alter column theme drop default;

update public.profiles set theme = null where theme = 'system';

comment on column public.profiles.theme is
  'light, dark or system once chosen in Settings, the sidebar or the palette; null until then.';
