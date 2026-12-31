"use client";

import Link from "next/link";

import { Search, User } from "@/components/icons";

import { TabPending } from "@/components/layout/at-once";
import { useDisplayName } from "@/components/profile-provider";
import { Button } from "@/components/ui/button";
import { initials } from "@/lib/initials";
import { searchTapped } from "@/lib/search-from";

/**
 * Search, from any screen.
 *
 * Records searches in place and keeps its month and filters, so it passes
 * its own handler. Everywhere else this is a link to Records with the search
 * open, which is the same address the keyboard shortcut and the command
 * palette already use.
 */
export function HeaderSearch({ onSearch }: { onSearch?: () => void }) {
  if (onSearch) {
    return (
      <Button
        variant="ghost"
        size="icon-touch"
        aria-label="Search records"
        onClick={(event) => {
          searchTapped(event.currentTarget);
          onSearch();
        }}
      >
        <Search className="size-5" aria-hidden="true" />
      </Button>
    );
  }

  return (
    <Button variant="ghost" size="icon-touch" asChild>
      <Link
        href="/records?search=1"
        aria-label="Search records"
        onClick={(event) => searchTapped(event.currentTarget)}
      >
        <Search className="size-5" aria-hidden="true" />
      </Link>
    </Button>
  );
}

/**
 * The avatar that opens More, with the user's initials.
 *
 * On the soft accent: the only control in the header that is a destination
 * rather than an action.
 */
export function HeaderProfile() {
  const name = useDisplayName();

  // Two letters at most. Somebody who has not set a name gets the icon:
  // a word in a 44px circle at 12px clips, and initials are what it means.
  const letters = initials(name);

  return (
    <Link
      href="/more"
      // The initials are in the name as well as on the circle: WCAG 2.5.3 is
      // about what is drawn, and a label without the visible text is one
      // somebody using voice control cannot say.
      aria-label={
        letters
          ? `${letters}. Your profile and settings`
          : "Your profile and settings"
      }
      className="bg-accent-soft text-accent pressable flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
    >
      <TabPending href="/more" />
      {letters ? (
        <span aria-hidden="true">{letters}</span>
      ) : (
        <User className="size-4" aria-hidden="true" />
      )}
    </Link>
  );
}
