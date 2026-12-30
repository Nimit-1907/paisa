/** What a page's `searchParams` holds: a key given twice arrives as a list. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** One value a key, the first when a hand-edited address repeats it. */
export function singleParams(
  params: SearchParams,
): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );
}
