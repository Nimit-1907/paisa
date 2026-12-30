"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { Info, Loader2, TriangleAlert, X } from "@/components/icons";
import { DrawnCheck } from "@/components/shared/drawn-check";
import { cn } from "@/lib/utils";

/** The circle the icon sits on: green for done, red for not, violet for news. */
function Mark({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full",
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * Toasts: one look, white on the light theme and raised on the dark one.
 *
 * One line that says what happened, and at most one button, which is nearly
 * always Undo: 44px of plain accent words rather than a second filled button
 * over the screen's own. How long one stays, and that it carries no full
 * stop, are settled in `lib/toast.ts`.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <Mark className="bg-toast-ok text-toast-ok-ink">
            <DrawnCheck />
          </Mark>
        ),
        info: (
          <Mark className="bg-toast-info text-toast-info-ink">
            <Info className="size-4" />
          </Mark>
        ),
        warning: (
          <Mark className="bg-toast-bad text-toast-bad-ink">
            <TriangleAlert className="size-4" />
          </Mark>
        ),
        error: (
          <Mark className="bg-toast-bad text-toast-bad-ink">
            <X className="size-4" />
          </Mark>
        ),
        loading: <Loader2 className="size-5 animate-spin" />,
      }}
      style={
        {
          // Sonner sets the system font on itself.
          fontFamily: "inherit",
          "--normal-bg": "var(--toast)",
          "--normal-text": "var(--text)",
          "--normal-border": "var(--toast-line)",
          "--border-radius": "var(--radius-toast)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "cn-toast shadow-toast! min-h-[52px]! gap-2! py-1! pr-2! pl-3! text-[15px]! leading-[1.35]!",
          icon: "m-0! size-6!",
          content: "min-w-0 flex-1 py-2",
          title: "font-medium!",
          description: "text-text-secondary! text-sm!",
          actionButton:
            "h-11! rounded-control! bg-transparent! px-3! text-[15px]! font-semibold! text-toast-action!",
          cancelButton:
            "h-11! rounded-control! bg-transparent! px-3! text-[15px]! font-semibold! text-text-secondary!",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
