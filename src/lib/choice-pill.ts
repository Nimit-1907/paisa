/** How a pill you choose from looks, on or off. The one place it is said. */
export function choicePill(active: boolean): string {
  return active ? "chosen" : "bg-surface text-text hoverable:bg-surface-muted";
}
