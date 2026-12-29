"use server";

import { z } from "zod";

import {
  type ActionResult,
  failFromDb,
  ok,
  parseInput,
} from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";

const hintsSchema = z.object({
  name: z.string().trim().max(100).nullable(),
  last4: z
    .string()
    .regex(/^\d{4}$/)
    .nullable(),
  type: z.enum(["expense", "income"]),
});

const cardSchema = z.object({
  last4: z.string().regex(/^\d{4}$/),
  accountId: z.uuid(),
});

/**
 * What this person chose before for the name and the card on a receipt.
 *
 * Only those two are asked about: the picture stays on the phone, and
 * nothing sent here is kept.
 */
export async function receiptHints(
  input: z.input<typeof hintsSchema>,
): Promise<
  ActionResult<{ categoryId: string | null; accountId: string | null }>
> {
  const parsed = parseInput(hintsSchema, input);
  if (!parsed.ok) return parsed;
  const { name, last4, type } = parsed.data;

  const supabase = await createClient();
  // The whole name, whatever its case: _ stands for the characters the
  // match gives a meaning to.
  const like = name ? name.replace(/[%_*\\]/g, "_") : null;
  const lastWith = (column: "note" | "payee") =>
    like
      ? supabase
          .from("transactions")
          .select("category_id, occurred_at")
          .eq("type", type)
          .not("category_id", "is", null)
          .ilike(column, like)
          .order("occurred_at", { ascending: false })
          .limit(1)
      : Promise.resolve({ data: [], error: null });

  const [noted, paid, card] = await Promise.all([
    lastWith("note"),
    lastWith("payee"),
    last4
      ? supabase
          .from("sms_account_hints")
          .select("account_id")
          .eq("last4", last4)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const error = noted.error ?? paid.error ?? card.error;
  if (error) return failFromDb(error, "Could not look that receipt up.");

  const [latest] = [...(noted.data ?? []), ...(paid.data ?? [])].sort(
    (a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at),
  );
  return ok({
    categoryId: latest?.category_id ?? null,
    accountId: card.data?.account_id ?? null,
  });
}

/** Which account a card's last digits are, for its next receipt or SMS. */
export async function rememberCard(
  input: z.input<typeof cardSchema>,
): Promise<ActionResult> {
  const parsed = parseInput(cardSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("remember_account", {
    p_last4: parsed.data.last4,
    p_account_id: parsed.data.accountId,
  });
  if (error)
    return failFromDb(error, "Saved, but could not remember that card");
  return ok();
}
