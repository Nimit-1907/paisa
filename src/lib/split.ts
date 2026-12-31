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
 * Up to this many people with a balance, the fewest payments are found by
 * trying every way to group them; the work doubles with each person more.
 */
const EXACT_UP_TO = 15;

/**
 * The fewest payments that bring every balance to zero. `net` is what the
 * group owes a member; below zero, what they owe it.
 *
 * People who square up among themselves need one payment fewer than there
 * are of them, so the fewest payments come from the most such groups:
 * owed 5, 3, 3 and owing 6, 5 is {5, 5} and {3, 3, 6}, three payments. In
 * each group whoever owes most pays whoever is owed most, until it is done.
 * Ties go by name, so the list is the same every time it is drawn.
 */
export function suggestPayments(members: MemberNet[]): Payment[] {
  const open = members.filter((member) => member.net !== 0n).sort(byNet);
  const groups = open.length <= EXACT_UP_TO ? squareGroups(open) : [open];
  return groups
    .flatMap(payDown)
    .sort((a, b) =>
      a.amount === b.amount
        ? a.fromName.localeCompare(b.fromName)
        : a.amount > b.amount
          ? -1
          : 1,
    );
}

function byNet(a: MemberNet, b: MemberNet): number {
  return a.net === b.net
    ? a.name.localeCompare(b.name)
    : a.net > b.net
      ? -1
      : 1;
}

/** The most groups these people fall into that each add up to zero. */
function squareGroups(people: MemberNet[]): MemberNet[][] {
  const all = (1 << people.length) - 1;
  // Each set of people is a number, a bit a person.
  const sums = new BigInt64Array(all + 1);
  const most = new Uint8Array(all + 1);
  const last = new Uint8Array(all + 1);
  for (let set = 1; set <= all; set += 1) {
    const low = 31 - Math.clz32(set & -set);
    sums[set] = sums[set & (set - 1)]! + people[low]!.net;
    let best = -1;
    for (let who = 0; who < people.length; who += 1) {
      if (!(set & (1 << who))) continue;
      const found = most[set ^ (1 << who)]!;
      if (found > best) {
        best = found;
        last[set] = who;
      }
    }
    most[set] = best + (sums[set] === 0n ? 1 : 0);
  }

  // Taken apart again: each time what is left adds up to zero, a new group.
  const groups: MemberNet[][] = [];
  for (let set = all; set > 0; set ^= 1 << last[set]!) {
    if (sums[set] === 0n || groups.length === 0) groups.push([]);
    groups.at(-1)!.push(people[last[set]!]!);
  }
  return groups;
}

/** Whoever owes most pays whoever is owed most, and again until done. */
function payDown(members: MemberNet[]): Payment[] {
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

/**
 * What your groups come to in your own currency. A group in another one
 * cannot be added to it, so `partial` says when such a group still has
 * something open, and the total must not be called the whole.
 */
export function groupsTotal(
  groups: { currencyCode: string; myNet: string }[],
  code: string,
): { coming: bigint; owing: bigint; partial: boolean } {
  let coming = 0n;
  let owing = 0n;
  let partial = false;
  for (const group of groups) {
    const net = BigInt(group.myNet);
    if (group.currencyCode !== code) partial ||= net !== 0n;
    else if (net > 0n) coming += net;
    else owing -= net;
  }
  return { coming, owing, partial };
}
