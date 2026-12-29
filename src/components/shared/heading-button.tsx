"use client";

import { Check, GripVertical, type Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";

/** The one action on a section's heading: violet words, with its icon. */
export function HeadingButton({
  icon: ButtonIcon,
  variant = "ghost",
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof Button>,
  "size" | "className" | "asChild"
> & {
  icon: Icon;
}) {
  return (
    <Button
      variant={variant}
      size="touch"
      // Words line up with the card's edge; a filled button does so itself.
      className={variant === "ghost" ? "text-accent -mr-2 px-3" : "-mr-1 px-3"}
      {...props}
    >
      <ButtonIcon className="size-4" aria-hidden="true" />
      {children}
    </Button>
  );
}

/** Turns the drag handles of the list under it on, and off again. */
export function ReorderButton({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <HeadingButton
      variant={on ? "default" : "ghost"}
      icon={on ? Check : GripVertical}
      onClick={() => onChange(!on)}
    >
      {on ? "Done" : "Reorder"}
    </HeadingButton>
  );
}
