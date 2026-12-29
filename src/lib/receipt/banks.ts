/** The bank a line or an account's name is about, by one name for each. */
const BANKS: [string, RegExp][] = [
  ["HDFC", /\bhdfc\b/i],
  ["ICICI", /\bicici\b/i],
  ["SBI", /\bsbi\b|\bstate bank\b/i],
  ["Axis", /\baxis\b/i],
  ["Kotak", /\bkotak\b/i],
  ["Yes Bank", /\byes bank\b/i],
  ["IDFC", /\bidfc\b/i],
  ["IndusInd", /\bindusind\b/i],
  ["PNB", /\bpnb\b|\bpunjab national\b/i],
  ["Bank of Baroda", /\bbob\b|\bbank of baroda\b/i],
  ["Bank of India", /(?<!(?:state|union|central) )\bbank of india\b/i],
  ["Canara", /\bcanara\b/i],
  ["Union Bank", /\bunion bank\b/i],
  ["Central Bank", /\bcentral bank\b/i],
  ["South Indian Bank", /\bsouth indian bank\b/i],
  ["Indian Bank", /\bindian bank\b/i],
  ["Federal", /\bfederal bank\b/i],
  ["IDBI", /\bidbi\b/i],
  ["RBL", /\brbl\b/i],
  ["AU", /\bau (?:small finance )?bank\b/i],
  ["Bandhan", /\bbandhan\b/i],
  ["HSBC", /\bhsbc\b/i],
  ["Amex", /\bamex\b|\bamerican express\b/i],
];

export function bankIn(text: string): string | null {
  return BANKS.find(([, said]) => said.test(text))?.[0] ?? null;
}
