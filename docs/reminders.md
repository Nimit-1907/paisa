# Bill reminders

A notification at 9 am, in the user's own time zone, the day before a
recurring expense or a card bill is due.

1. Settings saves this browser's push address in `reminder_devices`, with the
   session that asked.
2. `pg_cron` runs `ping_reminders()` every 15 minutes. If `reminders_due()` has
   anyone, it posts to the app with a secret from the vault.
3. `/api/reminders` takes them with `take_reminders()`, sends them with
   web-push, and marks them with `settle_reminders()`.

Not delivered: tried again on the next quarter hours, five times at most,
until 9 pm. A device that is signed out or refuses is dropped.

## Setting it up, once

1. `node scripts/set-up-reminders.mjs` makes the VAPID keys and saves them in
   Vercel. Without them the switch stays hidden.
2. `supabase db push --linked` adds the tables, the functions and the clock.
3. Tell the database where the app lives. Without it nothing is ever sent:

   ```sql
   select vault.create_secret('https://<site>/api/reminders', 'reminder_url');
   ```

4. Deploy.

## Looking into it

```sql
select * from public.reminders_due();                  -- who would hear now
select * from public.reminders_sent order by taken_at desc limit 20;
select status_code, content, error_msg from net._http_response
  order by created desc limit 20;                      -- what the app answered
```

To stop everything: `select cron.unschedule('paisa-bill-reminders');`

On an iPhone it works only from the Home Screen (iOS 16.4 and later).
