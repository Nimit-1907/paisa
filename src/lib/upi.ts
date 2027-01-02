import { fromMinor } from "@/lib/money";

/** "name@bank", as the database has it in split_members. */
export const UPI_ID = /^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$/;

/**
 * What a UPI app reads from a QR code: who is paid, how much, and for what.
 * No amount, and the app asks for it. UPI is rupees only.
 */
export function upiLink({
  id,
  name,
  amount,
  note,
}: {
  id: string;
  name: string;
  /** In paise. */
  amount: bigint;
  note: string;
}): string {
  // Spaces as %20: some UPI apps show the "+" of a form's encoding.
  const parts = [
    // The @ stays as it is: some apps do not read it encoded.
    `pa=${id}`,
    `pn=${encodeURIComponent(name)}`,
    ...(amount > 0n ? [`am=${fromMinor(amount, 2)}`] : []),
    "cu=INR",
    // By whole characters: half an emoji cannot be encoded.
    `tn=${encodeURIComponent([...note].slice(0, 50).join("").trim())}`,
  ];
  return `upi://pay?${parts.join("&")}`;
}
