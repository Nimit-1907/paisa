/**
 * Shared groups, the arithmetic that runs in the browser too: an equal
 * split (the same rule the database applies, so the sheet shows what will
 * be saved) and who should pay whom to settle up.
 */

/**
 * `amount` divided between `count` people, the odd paise going to the first
 * ones: ₹10.00 between three is 3.34, 3.33, 3.33. Mirrors add_split_bill.
 */
export function equalShares(amount: bigint, count: number): bigint[] {
  if (count <= 0) return [];
  const n = BigInt(count);
  const base = amount / n;
  const odd = Number(amount % n);
  return Array.from({ length: count }, (_, index) =>
    index < odd ? base + 1n : base,
  );
}

/**
 * The order an equal split hands its odd paise out in. It starts from a
 * different person by the bill's day and amount, so nobody collects them
 * all, and it is the same whoever's phone works it out.
 */
export function splitOrder(
  ids: string[],
  amount: bigint,
  day: string,
): string[] {
  if (ids.length === 0) return [];
  const sorted = [...ids].sort();
  const days = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) || 0;
  const start = Number((amount + BigInt(days)) % BigInt(sorted.length));
  return [...sorted.slice(start), ...sorted.slice(0, start)];
}

/** What is owed between two people: no more than one owes or the other is due. */
export function owedBetween(fromNet: bigint, toNet: bigint): bigint {
  const owes = fromNet < 0n ? -fromNet : 0n;
  const due = toNet > 0n ? toNet : 0n;
  return owes < due ? owes : due;
}

export type MemberNet = { id: string; name: string; net: bigint };
export type Payment = {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: bigint;
};

/**
 * The fewest payments, near enough, that bring every balance to zero: the
 * person who owes most pays the person owed most, as much as either can,
 * and again until nobody is left. `net` is what the group owes a member;
 * below zero, what they owe it. Ties go by name, so the list is the same
 * every time it is drawn.
 */
export function suggestPayments(members: MemberNet[]): Payment[] {
  const byNet = (a: MemberNet, b: MemberNet) =>
    a.net === b.net ? a.name.localeCompare(b.name) : a.net > b.net ? -1 : 1;

  const owed = members
    .filter((member) => member.net > 0n)
    .map((member) => ({ ...member }))
    .sort(byNet);
  const owing = members
    .filter((member) => member.net < 0n)
    .map((member) => ({ ...member, net: -member.net }))
    .sort(byNet);

  const payments: Payment[] = [];
  let i = 0;
  let j = 0;
  while (i < owing.length && j < owed.length) {
    const from = owing[i];
    const to = owed[j];
    const amount = from.net < to.net ? from.net : to.net;
    payments.push({
      fromId: from.id,
      fromName: from.name,
      toId: to.id,
      toName: to.name,
      amount,
    });
    from.net -= amount;
    to.net -= amount;
    if (from.net === 0n) i += 1;
    if (to.net === 0n) j += 1;
  }
  return payments;
}
