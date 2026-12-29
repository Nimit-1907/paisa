/**
 * Whether this is an iPhone or iPad. An iPad has reported itself as a Mac
 * since iPadOS 13, so touch support is part of the test.
 */
export function isIosDevice(): boolean {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}
