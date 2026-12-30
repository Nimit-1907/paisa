"use client";

import * as React from "react";
import { cn } from "cn";
import { wantsLessMotion } from "@/lib/motion";
import { Switch as SwitchPrimitive } from "radix-ui";

function Switch({
  className,
  size = "default",
  onCheckedChange,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default";
}) {
  const thumb = React.useRef<HTMLSpanElement>(null);

  // The knob pulls out like rubber as it goes, and lands round. `scale` is
  // its own property, so it does not disturb the slide.
  function squash() {
    if (wantsLessMotion()) return;
    thumb.current?.animate(
      [
        { scale: "1 1" },
        { scale: "1.38 0.82", offset: 0.35 },
        { scale: "0.92 1.06", offset: 0.75 },
        { scale: "1 1" },
      ],
      { duration: 320, easing: "ease-out" },
    );
  }

  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-all outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-accent aria-invalid:border-expense data-[size=default]:h-[18.4px] data-[size=default]:w-[32px] data-[size=sm]:h-[14px] data-[size=sm]:w-[24px] data-checked:bg-accent data-unchecked:bg-bar-muted data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      onCheckedChange={(checked) => {
        squash();
        onCheckedChange?.(checked);
      }}
      {...props}
    >
      <SwitchPrimitive.Thumb
        ref={thumb}
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full bg-background ring-0 transition-transform duration-200 group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)] dark:data-checked:bg-accent-foreground group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0 dark:data-unchecked:bg-foreground"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
