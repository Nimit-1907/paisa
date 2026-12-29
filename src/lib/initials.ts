/** "Asha Rao" is AR. Two letters at most: a third does not fit a circle. */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  // "Bangkok (sample)" is BS, not "B(".
  const spoken = words
    .map((word) => word.replace(/^\p{P}+/u, ""))
    .filter(Boolean);

  return (spoken.length > 0 ? spoken : words.slice(0, 1))
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase())
    .join("");
}
