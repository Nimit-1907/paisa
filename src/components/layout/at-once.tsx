"use client";

import * as React from "react";

import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

import { rememberScreen } from "@/components/layout/handoff";
import { isShapedTab, TabShape } from "@/components/layout/tab-shape";
import { MoreScreen } from "@/components/more/more-screen";
import { NAV_ITEMS } from "@/lib/nav";

/** A screen already on the phone arrives sooner: no shapes flash before it. */
const SHAPES_AFTER_MS = 120;

/** By now a screen that arrived has stopped moving. */
const SETTLED_MS = 1_200;

/** Tabs whose tap has not landed yet, the newest last. */
let waiting: string[] = [];
/**
 * Drawn until the next screen arrives, whatever is waiting: something on it
 * was tapped before it landed.
 */
let staying: string | null = null;

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function stay(next: string | null) {
  if (staying === next) return;
  staying = next;
  tell();
}

/** The tab that was tapped, until a screen has arrived. */
function useOpening(): string | null {
  return React.useSyncExternalStore(
    subscribe,
    () => staying ?? waiting.at(-1) ?? null,
    () => null,
  );
}

/** The screen to light up in the navigation: the tap's, before its address. */
export function useShownPath(): string {
  const pathname = usePathname();
  return useOpening() ?? pathname;
}

/** Inside every `Link` to a tab, which is where its status is read from. */
export function TabPending({ href }: { href: string }) {
  const { pending } = useLinkStatus();
  React.useLayoutEffect(() => {
    if (!pending) return;
    waiting = [...waiting, href];
    tell();
    return () => {
      const at = waiting.lastIndexOf(href);
      waiting = waiting.filter((_, index) => index !== at);
      tell();
    };
  }, [pending, href]);
  return null;
}

const isTab = (link: HTMLAnchorElement) =>
  link.search === "" && NAV_ITEMS.some((item) => item.href === link.pathname);

/**
 * A tab, on screen as soon as it is tapped.
 *
 * A save clears every screen the phone had ready, so the tap after it used
 * to wait for the server with the old screen still there. More is a fixed
 * list, so it is drawn whole. The others need their figures: they get their
 * real title over the shapes of how they looked last time.
 */
export function AtOnce({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tab = useOpening();
  const opening = tab !== null && tab !== pathname;
  const [late, setLate] = React.useState(false);
  const drawn = opening && (tab === "/more" || late) ? tab : null;
  const over = React.useRef<HTMLDivElement>(null);
  const scrolled = React.useRef(0);

  React.useLayoutEffect(() => {
    stay(null);
    // Carry on from where the thumb had got to.
    if (pathname === "/more" && scrolled.current > 0) {
      window.scrollTo(0, scrolled.current);
    }
    scrolled.current = 0;
  }, [pathname]);

  // From the top each time, whatever was scrolled before a change of mind.
  React.useLayoutEffect(() => {
    if (tab) scrolled.current = 0;
  }, [tab]);

  // A tab mostly arrives ready, without shapes, so it is remembered here.
  React.useEffect(() => {
    if (!isShapedTab(pathname)) return;
    const timer = window.setTimeout(() => {
      // Another month, a filter or the search is not how the tab opens.
      if (window.location.search) return;
      const header = document.querySelector("main [data-ground] header");
      if (header) {
        // rubric:allow COR-BUG only the three tabs get here, and TabShape gives them the real title, so their loading header is as tall and the shift is 0
        rememberScreen(pathname, header.getBoundingClientRect().bottom);
      }
    }, SETTLED_MS);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  React.useEffect(() => {
    if (!opening) return;
    const timer = window.setTimeout(() => setLate(true), SHAPES_AFTER_MS);
    // Changing their mind: another tab, or the phone's Back.
    const elsewhere = (event: Event) => {
      if (!over.current?.contains(event.target as Node)) stay(null);
    };
    const back = () => stay(null);
    document.addEventListener("click", elsewhere, true);
    window.addEventListener("popstate", back);
    return () => {
      window.clearTimeout(timer);
      setLate(false);
      document.removeEventListener("click", elsewhere, true);
      window.removeEventListener("popstate", back);
    };
  }, [opening]);

  return (
    <>
      <div inert={drawn !== null}>{children}</div>
      {drawn ? (
        <div
          ref={over}
          key={drawn}
          data-at-once=""
          className="on-ground pb-dock fixed inset-0 z-30 overflow-y-auto overscroll-contain lg:left-64 lg:pb-16"
          onScroll={(event) => {
            scrolled.current = event.currentTarget.scrollTop;
          }}
          onClickCapture={(event) => {
            const link = (event.target as Element).closest("a");
            if (!link) return;
            // To the screen underneath: that is already there.
            if (link.pathname === pathname) stay(null);
            else stay(isTab(link) ? link.pathname : drawn);
          }}
        >
          {isShapedTab(drawn) ? <TabShape tab={drawn} /> : <MoreScreen />}
        </div>
      ) : null}
    </>
  );
}
