-- Paisa: a Loan account type.
--
-- On its own because a new enum value cannot be used in the transaction
-- that adds it; the next migration uses it. A loan's balance is what is
-- owed, below zero, the way a card's already is, and an EMI is a recurring
-- transfer into it.

alter type public.account_type add value if not exists 'loan';
