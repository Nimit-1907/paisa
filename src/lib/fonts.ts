import { Manrope } from "next/font/google";

/**
 * One family for everything: Manrope, variable, used at 500, 600 and 800.
 *
 * latin-ext is not optional, the rupee sign lives there and a fallback ₹
 * beside Manrope digits is visible at every size. next/font fetches it at
 * build time and serves it from this origin, so nothing is requested from
 * Google at runtime and the CSP needs no exception.
 */
export const body = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
});
