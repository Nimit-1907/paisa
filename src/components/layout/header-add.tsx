"use client";

import { Plus } from "@/components/icons";
import { Button } from "@/components/ui/button";

/**
 * What a screen is for adding to, in its header: a plus on a phone, where
 * the title needs the row, and its words beside it from `sm`.
 */
export function HeaderAdd({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      size="touch"
      aria-label={label}
      className="mr-1 w-11 px-0 sm:w-auto sm:px-4"
      onClick={onClick}
    >
      <Plus className="size-5 sm:size-4" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </Button>
  );
}
