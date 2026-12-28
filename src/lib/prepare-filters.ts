import { tryToMinor } from "@/lib/money";
import type { TransactionFilters } from "@/lib/schemas/transactions";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * The filters as both the Records list and its totals apply them, prepared
 * once so the two can never disagree about what matches.
 *
 * The list sends its note search through PostgREST, which reads `*` in an
 * ilike value as `%`; the totals pass it to SQL, where `*` is a literal.
 * So `*` is turned into `%` here, and it is a wildcard on both. `%`, `_`
 * and `\` typed by the user are escaped first, so they stay literal.
 */
export function prepareFilters(
  filters: TransactionFilters | undefined,
  decimals: number,
) {
  return {
    notePattern: filters?.search
      ? filters.search
          .replace(/[%_\\]/g, (match) => `\\${match}`)
          .replaceAll("*", "%")
      : null,
    types: filters?.types?.length ? filters.types : null,
    // Checked again here, not only in the schema: the list interpolates them
    // into a PostgREST filter string, which a non-uuid could rewrite.
    accountIds: filters?.accountIds?.filter((id) => UUID.test(id)) ?? [],
    categoryIds: filters?.categoryIds?.length ? filters.categoryIds : null,
    worth: filters?.worth ? filters.worth === "worth" : null,
    min: filters?.minAmount ? tryToMinor(filters.minAmount, decimals) : null,
    max: filters?.maxAmount ? tryToMinor(filters.maxAmount, decimals) : null,
  };
}
