type Counted = {
  archived: boolean;
  includeInTotal: boolean;
  balance: bigint | string;
};

/**
 * The money somebody counts as theirs to spend: every open account they
 * ticked into their total, a card's debt included.
 *
 * One rule for the two screens that say it, Home and Accounts.
 */
export function spendable(accounts: readonly Counted[]): {
  total: bigint;
  count: number;
} {
  const counted = accounts.filter(
    (account) => !account.archived && account.includeInTotal,
  );
  return {
    total: counted.reduce((sum, account) => sum + BigInt(account.balance), 0n),
    count: counted.length,
  };
}
