import { type PaidRecord, type PayeeTotal, payeeTotals } from "@/lib/payees";
import { fromDb } from "@/lib/money";
import { getTintOf } from "@/lib/queries/categories";
import { createClient } from "@/lib/supabase/server";

/** What one request returns at most (PostgREST's own ceiling). */
const PAGE = 1000;

/**
 * Everyone paid since a moment, with what they were paid.
 *
 * Read in pages until one comes back short: a busy year is more than a
 * thousand records, and a total that quietly stopped at the first thousand
 * would be wrong without looking it.
 */
export async function getPayeeTotals(since: string): Promise<PayeeTotal[]> {
  const supabase = await createClient();
  const records: PaidRecord[] = [];
  const painting = getTintOf();

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("payee, amount, category:categories(id, name, icon, tint)")
      .eq("type", "expense")
      .not("payee", "is", null)
      .gte("occurred_at", since)
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);

    const tintOf = await painting;
    records.push(
      ...data.map((row) => ({
        payee: row.payee,
        amount: fromDb(row.amount).toString(),
        categoryName: row.category?.name ?? null,
        categoryIcon: row.category?.icon ?? null,
        categoryTint: tintOf(row.category?.id ?? null, row.category?.tint),
      })),
    );
    if (data.length < PAGE) return payeeTotals(records);
  }
}
