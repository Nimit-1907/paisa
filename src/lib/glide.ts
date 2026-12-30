export type Box = { left: number; top: number; width: number; height: number };

/** Leaves fast and settles. */
const out = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

const STEPS = 14;
/** The most it stretches, as a share of its own length. */
const STRETCH = 0.6;

/**
 * Where a chosen pill is on its way from one place to another.
 *
 * The edge in front leaves first and the one behind follows, so it stretches
 * towards where it is going and lands its own size. Along the way it moves
 * most in; the other way it only changes size.
 */
export function glidePath(from: Box, to: Box): Box[] {
  const across = Math.abs(to.left - from.left) >= Math.abs(to.top - from.top);
  const [start, size] = across
    ? (["left", "width"] as const)
    : (["top", "height"] as const);
  const [side, depth] = across
    ? (["top", "height"] as const)
    : (["left", "width"] as const);
  const forward = to[start] >= from[start];

  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const t = step / STEPS;
    const front = out(t / 0.75);
    const between = (a: number, b: number, share: number) =>
      a + (b - a) * share;
    const length = between(from[size], to[size], front);

    let near = between(
      from[start],
      to[start],
      forward ? out((t - 0.2) / 0.8) : front,
    );
    let far = between(
      from[start] + from[size],
      to[start] + to[size],
      forward ? front : out((t - 0.2) / 0.8),
    );
    // A long way would pull it into a bar: the edge behind keeps up.
    const most = length * (1 + STRETCH);
    if (far - near > most) {
      if (forward) near = far - most;
      else far = near + most;
    }

    return {
      [start]: near,
      [size]: far - near,
      [side]: between(from[side], to[side], front),
      [depth]: between(from[depth], to[depth], front),
    } as Box;
  });
}
