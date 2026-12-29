import { findCurrency } from "@/lib/currencies";
import type { CurrencySettings } from "@/lib/money";

/** A group's currency, for `CurrencyScope`: its code's symbol, its decimals. */
export function groupCurrency(
  code: string,
  decimals: number,
): CurrencySettings {
  return { code, symbol: findCurrency(code)?.symbol ?? code, decimals };
}
