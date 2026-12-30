/** One place in a figure: what it shows, and the digits it rolls past. */
export type Place = { char: string; strip: string[] | null };

const DIGIT = /^\d$/;

/**
 * What each place of a figure rolls through to get from one to the next.
 *
 * Read from the right, where the units are, so 999 to 1,000 rolls three
 * places and adds the rest. A larger figure rolls up and a smaller one down.
 */
export function rollPlaces(from: string, to: string, up: boolean): Place[] {
  const before = [...from].reverse();
  return [...to]
    .reverse()
    .map((char, index): Place => {
      const old = before[index];
      if (old === char || !old || !DIGIT.test(old) || !DIGIT.test(char)) {
        return { char, strip: null };
      }
      const strip = [old];
      for (let digit = Number(old); String(digit) !== char;) {
        digit = (digit + (up ? 1 : 9)) % 10;
        strip.push(String(digit));
      }
      return { char, strip };
    })
    .reverse();
}
