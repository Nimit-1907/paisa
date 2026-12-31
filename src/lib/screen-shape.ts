/**
 * What a screen looked like last time, for its loading shapes to be exactly
 * that: where its cards, tiles and lines of text sat.
 *
 * Only positions and sizes, never a word or a figure, and only on this
 * device. Like the recent searches, nothing depends on it: a screen with
 * nothing remembered draws the shape its `loading.tsx` gives it.
 */

const KEY = "paisa:shapes";

/**
 * `card` lies on the page and `hero` is a violet one, `ink` is anything on a
 * card, `line` a hairline.
 */
export type Kind = "card" | "hero" | "ink" | "line";
const KINDS: Kind[] = ["card", "hero", "ink", "line"];

/** The corner of a line of text, and of nothing painted beside one. */
const TEXT_CORNER = 6;

/** Kind, left, top, width, height, corner. */
export type Piece = [Kind, number, number, number, number, number];

export type Shape = {
  width: number;
  pieces: Piece[];
  /** How much lower than the loading header the real one ends. */
  shift?: number;
};

/** More than any screen shows at once. */
const MAX_PIECES = 160;

/** Screens remembered. One account, group or goal is a screen of its own. */
const MAX_SCREENS = 40;

type Shapes = Record<string, Shape | null>;

/** What was stored, or null when it is not a shape. */
export function readShape(value: unknown): Shape | null {
  if (typeof value !== "object" || value === null) return null;
  const { width, pieces, shift } = value as Partial<
    Record<keyof Shape, unknown>
  >;
  if (typeof width !== "number" || !Array.isArray(pieces)) return null;
  const good = pieces.filter(
    (piece): piece is Piece =>
      Array.isArray(piece) &&
      piece.length === 6 &&
      KINDS.includes(piece[0] as Kind) &&
      piece.slice(1).every((part) => Number.isFinite(part)),
  );
  if (good.length === 0) return null;
  return {
    width,
    pieces: good.slice(0, MAX_PIECES),
    ...(Number.isFinite(shift) ? { shift: shift as number } : null),
  };
}

let shapes: Shapes | null = null;

function all(): Shapes {
  if (shapes) return shapes;
  shapes = {};
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(KEY) ?? "{}",
    );
    if (typeof stored === "object" && stored !== null) {
      for (const [route, value] of Object.entries(stored)) {
        shapes[route] = readShape(value);
      }
    }
  } catch {
    // Private window, or not ours: the screens have shapes of their own.
  }
  return shapes;
}

export function shapeOf(path: string): Shape | null {
  return all()[path] ?? null;
}

/** With this one the newest, and the oldest let go when there are too many. */
export function withShape(before: Shapes, path: string, shape: Shape): Shapes {
  const others = Object.entries(before).filter(([route]) => route !== path);
  return Object.fromEntries([...others.slice(1 - MAX_SCREENS), [path, shape]]);
}

/**
 * What this tab knows and what is stored, in the stored order: that is the
 * order the screens were last seen in, in any tab.
 */
export function newestLast(mine: Shapes, stored: Shapes): Shapes {
  const onlyMine = Object.entries(mine).filter(([route]) => !(route in stored));
  return { ...Object.fromEntries(onlyMine), ...stored };
}

export function rememberShape(path: string, shape: Shape): void {
  // Read again first: another tab may have remembered a screen since.
  const mine = shapes;
  shapes = null;
  const next = withShape(newestLast(mine ?? {}, all()), path, shape);
  shapes = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Kept until the app is closed.
  }
}

/** Pieces of one line of text, "₹" and "2,93,364", as one bar. */
export function joinLines(pieces: Piece[]): Piece[] {
  const joined: Piece[] = [];
  for (const piece of pieces) {
    const last = joined.at(-1);
    if (last) {
      const [, x, y, w, h] = last;
      const middle = piece[2] + piece[4] / 2;
      const gap = piece[1] - (x + w);
      if (middle > y && middle < y + h && gap > -2 && gap <= 3) {
        const top = Math.min(y, piece[2]);
        const bottom = Math.max(y + h, piece[2] + piece[4]);
        last[3] = piece[1] + piece[3] - x;
        last[2] = top;
        last[4] = bottom - top;
        continue;
      }
    }
    joined.push([...piece]);
  }
  return joined;
}

/** All the ink as one outline, so that one light can pass over all of it. */
export function inkPath(pieces: Piece[]): string {
  return pieces
    .filter(([kind]) => kind === "ink")
    .map(([, x, y, w, h, corner]) => {
      const r = Math.min(corner, w / 2, h / 2);
      return (
        `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}` +
        `v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
        `h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}` +
        `v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`
      );
    })
    .join("");
}

/** How far across something can be seen before it is cut off. */
type Seen = { left: number; right: number };

const clear = (colour: string) =>
  colour === "transparent" || /^rgba\(.*, 0\)$|\/ 0\)$/.test(colour);

/**
 * The shape of what is on the screen now, below `top` and above the fold.
 * Read once, after the screen has settled.
 */
export function takeShape(root: Element, top: number): Shape | null {
  const page = root.getBoundingClientRect();
  const fold = window.innerHeight;
  const pieces: Piece[] = [];
  const round = Math.round;
  const card = root.querySelector(".panel");
  const white = card ? getComputedStyle(card).backgroundColor : "";

  const add = (kind: Kind, box: DOMRect, corner: number) => {
    if (box.bottom <= top || box.top >= fold) return;
    pieces.push([
      kind,
      round(box.left - page.left),
      round(box.top - top),
      round(box.width),
      Math.max(1, round(box.height)),
      round(corner),
    ]);
  };

  /** A name cut short with an ellipsis is as long as what is left of it. */
  const words = (node: Text, seen: Seen): Piece[] => {
    if (!node.data.trim() || !node.parentElement) return [];
    const range = document.createRange();
    range.selectNodeContents(node);
    const size = parseFloat(getComputedStyle(node.parentElement).fontSize);
    const height = round(size * 0.8);
    const lines: Piece[] = [];
    for (const box of range.getClientRects()) {
      const left = Math.max(box.left, seen.left);
      const width = Math.min(box.right, seen.right) - left;
      if (width <= 2 || box.top < top - 1 || box.top >= fold) continue;
      lines.push([
        "ink",
        round(left - page.left),
        round(box.top + (box.height - height) / 2 - top),
        round(width),
        height,
        TEXT_CORNER,
      ]);
    }
    return lines;
  };

  /** `under` is the colour it lies on. */
  const walk = (element: Element, under: string, seen: Seen) => {
    if (pieces.length >= MAX_PIECES || element.tagName === "HEADER") return;
    const box = element.getBoundingClientRect();
    // Nothing under the fold is measured, however long the list.
    if (box.top >= fold) return;
    const style = getComputedStyle(element);
    // Not drawn, for a screen reader only, floating over the page, or behind
    // a row until it is swiped.
    if (
      style.visibility === "hidden" ||
      style.opacity === "0" ||
      style.position === "fixed" ||
      element.hasAttribute("data-behind") ||
      (box.width <= 1 && box.height <= 1)
    ) {
      return;
    }
    const corner = parseFloat(style.borderTopLeftRadius) || 0;

    if (element instanceof SVGElement) {
      if (box.width >= 18) add("ink", box, box.width > 32 ? 12 : 6);
      return;
    }

    const colour = style.backgroundColor;
    const painted = !clear(colour) || style.backgroundImage !== "none";
    if (element !== root && box.top >= top - 1 && painted && colour !== under) {
      // A tile, a field, a button, a pill: one thing, whatever is on it.
      if (colour !== white && box.height <= 72) {
        add("ink", box, corner);
        return;
      }
      add(element.classList.contains("bg-hero") ? "hero" : "card", box, corner);
      under = colour;
    } else if (box.width > 40 && box.top >= top) {
      const width = parseFloat(style.borderTopWidth);
      if (width > 0 && corner === 0) {
        add("line", new DOMRect(box.left, box.top, box.width, 1), 0);
      }
      if (parseFloat(style.borderBottomWidth) > 0 && corner === 0) {
        add("line", new DOMRect(box.left, box.bottom - 1, box.width, 1), 0);
      }
    }

    if (style.overflowX !== "visible") {
      seen = {
        left: Math.max(seen.left, box.left),
        right: Math.min(seen.right, box.right),
      };
    }

    let text: Piece[] = [];
    for (const child of element.childNodes) {
      if (child instanceof Text) text.push(...words(child, seen));
      else if (child instanceof Element) {
        pieces.push(...joinLines(text));
        text = [];
        walk(child, under, seen);
      }
    }
    pieces.push(...joinLines(text));
  };
  walk(root, "", page);

  // Joined again, for a symbol and its figure in elements of their own.
  // Text alone: the bars of a chart are as close, and stay bars.
  const isText = ([kind, , , , , corner]: Piece) =>
    kind === "ink" && corner === TEXT_CORNER;
  const ink = joinLines(pieces.filter(isText));
  const rest = pieces.filter((piece) => !isText(piece));
  return pieces.length > 0
    ? { width: round(page.width), pieces: [...rest, ...ink] }
    : null;
}
