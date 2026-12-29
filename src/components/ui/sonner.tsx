"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CheckCircle2 as CircleCheckIcon,
  Info as InfoIcon,
  Loader2 as Loader2Icon,
  OctagonX as OctagonXIcon,
  TriangleAlert as TriangleAlertIcon,
} from "@/components/icons";

/**
 * Toasts, in the app's own tokens.
 *
 * The variables sonner reads were pointed at `--popover` and `--radius`,
 * neither of which this app defines, `--color-popover` is the Tailwind
 * theme key, not a raw custom property, so every toast was falling back to
 * sonner's own colours and sitting outside the design language entirely.
 * They are the raw tokens now, with the 14px toast radius.
 *
 * A hairline border and no fill of its own: a toast reports, it does not
 * ask to be chosen.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        // A soft green tile with a tick, the same square the rest of the
        // app puts an icon on. The toast is the only confirmation a save
        // gets, so its one piece of colour is worth drawing properly.
        success: (
          <span className="bg-income-soft text-text flex size-6 shrink-0 items-center justify-center rounded-[9px]">
            <CircleCheckIcon className="size-3.5" />
          </span>
        ),
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          // Sonner sets the system font on itself.
          fontFamily: "inherit",
          "--normal-bg": "var(--surface)",
          "--normal-text": "var(--text)",
          "--normal-border": "var(--hairline)",
          "--border-radius": "var(--radius-toast)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast text-sm",
          description: "text-text-secondary",
          // The undo in a toast is the only safety net behind a delete, so
          // it is a filled pill rather than a link, the same shape as the
          // primary button everywhere else.
          actionButton:
            "bg-accent! text-on-accent! rounded-control! h-8! px-3! text-xs! font-semibold!",
          cancelButton:
            "bg-surface-muted! text-text! rounded-full! h-8! px-3! text-xs! font-semibold!",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
