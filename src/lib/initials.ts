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

/**
 * Letters that tell these people apart: "As" and "An" for Asha and Anil,
 * "Kab" and "Kar" for Kabir and Karan. Three at most, so two people who
 * share those can still look the same: write the name where it matters.
 */
export function apart(names: string[]): string[] {
  const lower = names.map((name) => name.trim().toLowerCase());
  return names.map((name, index) => {
    const trimmed = name.trim();
    if (/\s/.test(trimmed)) return initials(trimmed);
    const letters = Array.from(trimmed);
    let count = 1;
    while (
      count < Math.min(3, letters.length) &&
      lower.some(
        (other, at) =>
          at !== index &&
          other.startsWith(letters.slice(0, count).join("").toLowerCase()),
      )
    ) {
      count += 1;
    }
    return (
      (letters[0] ?? "").toUpperCase() +
      letters.slice(1, count).join("").toLowerCase()
    );
  });
}
