import * as React from "react";

import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";

/*
 * Buttons.
 *
 * One filled button to a screen, for its one main action; everything else
 * is the soft fill or nothing at all. All of them take the `control`
 * radius: pills are for choices, not for actions. A press gives slightly.
 * Focus is handled globally in globals.css, a 2px accent outline.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center text-sm font-semibold whitespace-nowrap select-none transition-[transform,background-color,border-color,color,box-shadow] duration-[80ms] ease-out motion-reduce:transition-none active:not-aria-[haspopup]:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        /*
         * The primary action: the accent, and a label that names its result.
         *
         * Same shape as every other button. It used to be a full pill, on
         * the theory that one round thing among square ones is
         * unmistakable; in practice a pill beside a squared Cancel read as
         * two different kinds of control rather than a pair. Ink against a
         * surface is emphasis enough, and the shape now says only "button".
         */
        default:
          "bg-accent text-on-accent rounded-control hoverable:opacity-90",
        /** The bold variant of primary, for a dock or a tile. */
        accent: "bg-accent text-on-accent rounded-control hoverable:opacity-90",
        secondary:
          "bg-surface-muted text-text rounded-control hoverable:opacity-80",
        outline:
          "bg-surface-muted text-text rounded-control hoverable:opacity-80",
        ghost:
          "text-text rounded-control border border-transparent hoverable:bg-surface-muted",
        /**
         * Destructive is expense-coloured text on a flat surface, never a
         * filled red button. A filled one reads as the primary action on a
         * screen where it is almost never what somebody came to do, and
         * every use of it is behind a confirmation anyway.
         */
        destructive:
          "text-expense bg-expense-soft rounded-control hoverable:opacity-80",
        link: "text-text rounded-control underline underline-offset-4",
      },
      size: {
        default: "h-9 gap-1.5 px-3",
        xs: "h-6 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 px-2.5 text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-4",
        icon: "size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
        /*
         * Paisa: mobile tap targets must be >= 44x44px (CLAUDE.md), which
         * the sizes above are not. Use `touch` / `icon-touch` for anything a
         * thumb hits on a phone.
         */
        touch: "h-11 gap-2 px-4 text-sm",
        "icon-touch": "size-11",
        /** The one thing a sheet, a dialog or an empty screen is for. */
        main: "h-[52px] gap-2 px-5 text-base",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
