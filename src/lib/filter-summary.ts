import type { TransactionFilters } from "@/lib/schemas/transactions";

/** How many filters are on, for "Filters · 2". A date range is one. */
export function countFilters(filters: TransactionFilters): number {
  let count = 0;
  if (filters.search) count += 1;
  if (filters.types?.length) count += 1;
  if (filters.accountIds?.length) count += 1;
  if (filters.categoryIds?.length) count += 1;
  if (filters.tagNames?.length) count += 1;
  if (filters.minAmount) count += 1;
  if (filters.maxAmount) count += 1;
  if (filters.from || filters.to) count += 1;
  if (filters.worth) count += 1;
  return count;
}
