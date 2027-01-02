# Groups, done properly

Status: steps 1 (safe figures), 2 (the group screen) and 3 (add a bill)
approved and built.
The rest is not built, and
section 10 has to be answered before steps 4 and 5.
Board: https://claude.ai/artifact/GhvEW7bBMKVZ5CZ6f1jxTN

## Why

Paisa can already split a bill and settle up. It works for three careful
people. It is slow to add a bill, hard to read with 9 to 15 people, and it
lets two people save the same payment twice. The goal is that a whole trip
can be run from one phone in seconds a bill, that everyone trusts the
figures, and that paying back is two taps.

**Works when:** a bill for 15 people is saved in under 10 seconds, the group
screen says who owes whom without scrolling, and no ordinary mistake (double
tap, two people recording one payment, someone leaving) makes a balance wrong.

**Would be a failure:** a figure nobody can explain, a warning that blocks a
real bill, or anything in one person's own records changed by another person.

## 1. What is there today (audit)

Good, and kept: money in minor units, shares that must add up, every write
through a checked database function, only members can read, names that a
person can take over when they join, your share posted as spending and the
rest as money lent, a currency per group.

Found by reading the code. B1, B2 and B3 were then reproduced against the
database before they were fixed.

### Bugs

| #   | What goes wrong                                                                                            | Where                                                     | How bad |
| --- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------- |
| B1  | The person who made a group deletes their account and the whole group goes, for everyone                   | `split_groups.user_id` is `on delete cascade`             | High    |
| B2  | Payer and receiver both record one payment, and it counts twice                                            | `settle_split`                                            | High    |
| B3  | A slow save tried again, or a double tap in two tabs, makes two bills                                      | `add_split_bill`, `settle_split`                          | High    |
| B4  | Someone leaves while owing money, with no warning                                                          | `leave_split_group`, group screen                         | Medium  |
| B5  | Only the person who added a bill can fix it. If their account is gone, nobody can                          | `edit_split_bill`, `delete_split_bill`                    | Medium  |
| B6  | If somebody else adds a bill you paid, you cannot put it in your records                                   | `split_apply_bill` posts only when the adder is the payer | Medium  |
| B7  | A payment larger than the debt saves without a word                                                        | `settle_split`, `settle-sheet.tsx`                        | Medium  |
| B8  | "The fewest payments" is not always the fewest: owed 5, 3, 3 and owing 6, 5 gives 4 payments, 3 are enough | `suggestPayments`                                         | Low     |
| B9  | The odd paise always land on the first person listed                                                       | `equalShares`, `split_apply_bill`                         | Low     |

### Missing

Nobody can remove a person who joined, so a leaked link stays a problem. No
UPI, no reminder, no way to say "I paid" and have it confirmed, no shares
split, no trip fund.

### Hard to use

Adding a bill is a long form with a tick list. Fifteen people is fifteen
rows, twice. An uneven split makes you type every amount. Balances are a list
with no picture. The rest of the app's Add Record is far quicker than this.

## 2. Edge cases, and what happens

| Case                                              | What Paisa does                                                                     |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Some people were not in it                        | Tap them out. The rest share it                                                     |
| Uneven split, only two differ                     | Type those two. The blanks share the rest                                           |
| Typed amounts pass the bill                       | The line says "₹1,199 too much" and Save waits                                      |
| Paise that do not divide                          | Spread by turn, not always to the same person                                       |
| Paid back in parts                                | Any amount up to the debt. The rest stays owed                                      |
| Paid more than owed                               | Says so first, then saves if you mean it. The extra becomes money owed to you       |
| Paid before any bill                              | The same: an advance, shown as owed to you                                          |
| Refund on a bill                                  | Edit the bill to what it cost in the end. Balances follow                           |
| A bill edited after settling                      | Payments stay. Only the difference is owed again                                    |
| Both people record a payment                      | The second is told, and can still save if it is a second payment                    |
| Same bill added twice                             | The line asks "Same as Dinner, yesterday?" and Save becomes "Add anyway"            |
| Two people edit one bill                          | The second is told it changed and sees the new version. Nothing is overwritten      |
| Someone joins late                                | Add them. Old bills do not include them                                             |
| Someone leaves owing                              | Warned first. Their name, share and debt stay                                       |
| Someone was removed                               | Same as leaving, and the link is renewed. Any member can still pass the new link on |
| Someone does not use Paisa                        | A name only. Whoever is in the group records their payments                         |
| They never pay                                    | It stays owed. Remind again any time                                                |
| The group's maker leaves or deletes their account | The group passes to the longest-standing member who uses Paisa                      |
| No signal                                         | Paisa is online only. What was typed is kept, and Resume puts it back               |
| 15 people                                         | Every screen is checked at 3, 9 and 15                                              |

## 3. What to build, in order

**First: the eight must-haves**

1. Add a bill quickly
2. Uneven split (Equally, Amount, Shares)
3. Who owes whom, as one chart
4. Settle up with UPI
5. Remind
6. Confirm a payment
7. Duplicate warning
8. Leaving warning

with bugs B1 to B9 fixed on the way.

**Then: trip fund** (kept by the user).

**Later, not in this plan:** saved sets like "Red car", the What changed
list, several people paying one bill, the Spending screen, the days someone
was there, letting someone off, a view-only link. The board shows them; the
database must not block them.

**Not building:** other currencies inside a group, percent split, trip
budget, each person's share on Spending, export, the Everyone's / Yours
switch, working offline, collecting money through Paisa itself.

## 4. How it works

### Add a bill

Full screen like Add Record, built from its parts (`FullScreenSheet`, the
keypad, `entryStatus`'s one line). Everyone is in to begin with. Up to six
people are faces to tap; above six it is a face stack and "15 people, ₹600
each", which opens a grid of everyone. Three buttons: who paid, how it is
split, the date. One row says where it goes in your own records. It keeps
what was typed if closed, like Add Record. It fits 360 by 640 at 15 people.

The category is guessed from the note by the rules Add Record already uses,
and is only for your own share: a bill has no category of its own.

### Splits

The database keeps storing `equal` or `exact`. Shares ("2 for the couple")
and blanks are worked out into exact amounts in the browser by one tested
function in `lib/split.ts`, and the database still checks they add up. How
it was split is remembered beside it so an edit opens the same way.

Odd paise start from a different person by the bill's date and amount, so
the same bill always gives the same answer and no one person collects them.

### Who owes whom

One bar a person, up for owed to them and down for owing, slid like the
day bars. Tapping "All 15 people" gives the list, and a person opens the sum
behind their figure. Settle up shows three payments, yours first, then the
rest in a sheet. `suggestPayments` finds the true fewest for groups of up to
15 people with a balance, and falls back to today's way above that.

### Payments and confirming

A payment has a state: `waiting`, `confirmed` or `refused`. **Only confirmed
payments count in balances.**

- You record money you received: confirmed at once.
- You record money you paid to someone who uses Paisa: waiting. They see
  "Kabir says they paid you" with Got it and Not yet.
- Either side is a name only, or you record it for two others: confirmed at
  once, since there is nobody to ask. If exactly one of those two uses
  Paisa, and is the receiver, it waits for them.
- Not yet makes it refused. It stops asking the receiver, and the payer sees
  it and can send it again or delete it. A refused payment never counts.
- Waiting never confirms by itself. The payer can remind.
- Payments already saved become confirmed, so no balance moves on release.

What goes in your own records goes in when you say you paid, because the
money did leave your account. Deleting the payment takes it out. A refusal
never touches it: only you change your records. The receiver chooses an
account, or none, when they tap Got it.

### UPI

Each person may add their UPI ID to their name in a group; anyone in the
group may add one for a name-only person. Everyone in the group can see it,
and the field says so. Pay opens `upi://pay` with the ID, name, amount and
the group's name. Coming back, Paisa asks "Did it go through?": it cannot
know by itself. Only for groups in INR.

**Known risk:** some UPI apps refuse links to a personal ID or cap them.
So the same sheet always offers a QR code and Copy UPI ID. This is tried
on real phones with GPay, PhonePe and Paytm **before** the rest of the UPI
work. If links fail, QR and copy become the main way.

### Remind

The phone's share sheet, or WhatsApp, with a message you can read first:
who, how much, which group, and your UPI ID if you added one. Paisa sends
nothing by itself and stores no phone number.

### Duplicates and double taps

Two separate things:

- **The same tap twice:** each new bill or payment carries an id made when
  its sheet opened. The database saves that id once and returns the first.
- **Two people, one bill:** same amount within three days of the date (for a
  payment, also the same two people) comes back as "looks the same". The
  database checks, not only the screen, under a lock on the group. Saving
  again on purpose goes through. It warns and never blocks.

### Who may change what

The person who added a bill, the person who paid it and the group's maker
may edit or delete it. A payment: the two people in it, whoever recorded it
and the maker. The row then says "Changed by Asha". An edit carries the
version it started from, and a stale one is refused.

**Step 1 is stricter.** Until the line below exists, a bill or payment that
is in the records of whoever added it can only be changed by them, while they
are in the group. Otherwise their records would go wrong without a word.

Your own records are only ever changed by you. If somebody else changes a
bill you have in your records, the bill says "Your records still say ₹700"
with one button to bring them up to date. If it was deleted, the same line
sits on the group screen until you remove or keep the record.

The payer can put a bill somebody else added into their own records, from
the bill itself (B6).

### Leaving, removing, handing over

Leaving with a balance asks first and offers Settle up. The maker can remove
a joined person: they become a name only, and the invite link is renewed.
The maker may now leave too. When the maker leaves or their account goes,
the group passes to the member who uses Paisa and joined first (for people
who joined before this was kept, when their name was added); if there is none
it is deleted. The only one who uses Paisa cannot leave, only delete. Deleting a group says who still owes.

### Trip fund (second)

A fund is a special member of the group, at most one, never in an equal
split and never in the chart. Putting money in is a payment to it; a bill
"paid by the fund" is a bill it paid. So balances need no new sums, and
what is left goes back as ordinary suggested payments.

One person holds the money, and is named on the fund. Money paid in waits
for that person's Got it.

In your own records money you put in is money lent, not spending, because
the unspent part comes back. A fund bill does not post by itself. When the
fund is closed, what came back is money got back and what did not is
offered as one spending record in a category you pick. The holder's own
account is not touched by other people's money unless they add it.

## 5. Constraints

- All of CLAUDE.md: money, RLS, tap sizes, 360px, no em dash, AA in both
  themes, the shared components. New parts go in the shared set.
- Every write is a database function that checks membership. No table is
  opened for direct writes.
- Migrations keep old bills and payments exactly as they balance today. A
  test compares every group's balances before and after.
- `split_balances` feeds net worth on Accounts, so both must agree.
- Old installed copies of the app keep working while the new one rolls out:
  existing functions keep their arguments, new ones have defaults.

## 6. Approaches considered

**A. Build on the tables that are there (picked).** Add columns and a few
functions, replace the screens. Balances stay one view. Least risk for data
that is live.

**B. An event log.** Every change is an event and balances are replayed from
it. History and undo come free, but it means moving live money data and
rewriting everything that reads it, for a list we have put off.

**C. Screens only.** Fast, and it looks better, but the double payment and
the vanishing group would still be there.

A was recommended and is the builder's call to overturn only by asking.

## 7. Build order

Each step is its own branch, can go live by itself, and ends with its tests
passing.

1. **Safe figures.** B1 to B5, B7, B9: handover, duplicate and double-tap
   guards, versions, who may edit, leaving and removing. Few new screens.
2. **The group screen.** Chart, everyone, the sum behind a figure, settle
   list, true fewest payments (B8), empty, loading and failed states.
3. **Add a bill.** Full screen, faces and grid, the three splits, the
   duplicate line, B6 and "Your records still say".
4. **Paying back.** Try UPI on real phones first. Then confirm, UPI, QR,
   remind.
5. **Trip fund.**

Step 1 goes first because it stops wrong balances for people using it now.

## 8. How it is tested

- Database tests for every rule above: who may do what, both sides of every
  state, two saves at the same moment, the maker's account deleted.
- Unit tests for splitting and fewest payments, with thousands of random
  groups: shares add up to the bill, payments end at zero, never more
  payments than today.
- End to end with two signed-in people: add, edit, clash, pay, confirm,
  refuse, leave.
- Every screen at 3, 9 and 15 people, 360 by 640 and 390 by 844, light and
  dark, plus one tablet and one desktop width.
- By hand on a phone: UPI, WhatsApp, the QR scanned by another phone.

## 9. Left to the builder

Names of columns and functions, how files are split, exact wording that
follows the board, animation within the motion rules.

## 10. Open, from the review

None of these touches step 1.

**Before step 4 (confirming a payment)**

- What the payer sees while a payment waits. Their account is already lower
  and the debt is still there, so net worth would dip by the amount.
  Proposal: show it as "₹700 waiting for Ravi", count it for the payer's own
  net worth, and leave it out of what is suggested to pay.
- Both record the same payment: the receiver's own entry should confirm the
  waiting one, not add a second.
- A payment recorded by a third person between two who use Paisa waits for
  the receiver, always. This replaces "you record it for two others:
  confirmed at once".
- The receiver goes while a payment waits: whoever looks after the group
  may confirm it.
- A confirmed payment is not edited. It is deleted and recorded again.
- An overpayment in your own records: the part owed is spending, the rest is
  money lent.

**Before step 5 (trip fund)**

- Closing it must not take money from the account twice: what did not come
  back has to turn the lent money into spending, not add spending to it.
- A bill larger than the fund: blocked, or owed to whoever holds it.
- Who holds it when the holder leaves.
- Money put in waits for the holder although the fund is not a person.
