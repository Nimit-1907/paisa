# Bill reminders

**Why.** A bill is easy to miss unless Paisa is open. A phone notification the
morning before leaves a day to move the money.

**Decided by the user (2026-12-31).** 9 am the day before; the name and the
amount on the lock screen; recurring expenses and card bills. Not debts, not
the due day itself. This replaces the older "reminders in the app only".

**Behaviour**
- Off until turned on in Settings, for that device alone.
- One notification a day, however many bills. A tap opens the bill, or Home
  when there are several.
- "Due" is what Home says: the rule's next day that is not skipped, already
  paid early or past its end; and what a card that is not archived owes.
- A device belongs to the sign-in that turned it on. When that session ends,
  by any route, nothing more is sent to it.
- Turned on after 9 am, or the send failed: it goes at the next quarter hour,
  until 9 pm, five tries at most. Never two for the same day once one landed.

**Approaches**
1. *Database clock, app sends (chosen).* pg_cron already posts recurring
   records. It asks the app to send, and the app takes what is due with a
   secret the database made. No key that can read everybody's data.
2. *Vercel cron.* Once a day on this plan, so one time zone only.
3. *Supabase Edge Function.* A second place to deploy and test for one call.

**Not included.** Choosing the hour, per-bill switches, email, budget alerts.
