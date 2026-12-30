"use client";

import * as React from "react";

import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

import { MoreScreen } from "@/components/more/more-screen";

/** Links to More whose tap has not landed yet. */
let waiting = 0;
/** A row on it was tapped before it landed: it stays until that arrives. */
let leaving = false;

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function setLeaving(next: boolean) {
  if (leaving === next) return;
  leaving = next;
  tell();
}

/** True from the tap on More until a screen has arrived. */
export function useMoreOpening(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => waiting > 0 || leaving,
    () => false,
  );
}

/** Inside every `Link` to More, which is where its status is read from. */
export function MorePending() {
  const { pending } = useLinkStatus();
  React.useLayoutEffect(() => {
    if (!pending) return;
    waiting += 1;
    tell();
    return () => {
      waiting -= 1;
      tell();
    };
  }, [pending]);
  return null;
}

/**
 * More, on screen the moment it is tapped.
 *
 * A save clears every screen the phone had ready, so the tap after it used
 * to wait for the server with nothing moving. More is a fixed list, so it is
 * drawn here over the old screen until the real one, which looks the same,
 * takes its place.
 */
export function MoreAtOnce({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const opening = useMoreOpening() && pathname !== "/more";
  const over = React.useRef<HTMLDivElement>(null);
  const scrolled = React.useRef(0);

  React.useLayoutEffect(() => {
    setLeaving(false);
    // Carry on from where the thumb had got to.
    if (pathname === "/more" && scrolled.current > 0) {
      window.scrollTo(0, scrolled.current);
    }
    scrolled.current = 0;
  }, [pathname]);

  React.useEffect(() => {
    if (!opening) return;
    // From the top each time, whatever was scrolled before a change of mind.
    scrolled.current = 0;
    // Changing their mind: another tab, or the phone's Back.
    const elsewhere = (event: Event) => {
      if (!over.current?.contains(event.target as Node)) setLeaving(false);
    };
    const back = () => setLeaving(false);
    document.addEventListener("click", elsewhere, true);
    window.addEventListener("popstate", back);
    return () => {
      document.removeEventListener("click", elsewhere, true);
      window.removeEventListener("popstate", back);
    };
  }, [opening]);

  return (
    <>
      <div inert={opening}>{children}</div>
      {opening ? (
        <div
          ref={over}
          className="on-ground pb-dock fixed inset-0 z-30 overflow-y-auto overscroll-contain lg:left-64 lg:pb-16"
          onScroll={(event) => {
            scrolled.current = event.currentTarget.scrollTop;
          }}
          onClickCapture={(event) => {
            const link = (event.target as Element).closest("a");
            if (!link) return;
            // To the screen underneath: that is already there.
            setLeaving(link.pathname !== "/more" && link.pathname !== pathname);
          }}
        >
          <MoreScreen />
        </div>
      ) : null}
    </>
  );
}
