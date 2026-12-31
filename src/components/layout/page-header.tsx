import Link from "next/link";

import { ArrowLeft } from "@/components/icons";
import { HeaderProfile, HeaderSearch } from "@/components/layout/header-chrome";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * The top of every screen that is not about a stretch of time (those have
 * `TitleHeader`): its name, one line of fact under it, this screen's own
 * action if it has one, search and the profile.
 */
export function PageHeader({
  title,
  description,
  actions,
  back,
  loading = false,
}: {
  title: string;
  /**
   * What is true of it now: "14 accounts", "Weekly on Thu". Left out when
   * all it could say is what the title says.
   */
  description?: React.ReactNode;
  /** One control: on a 360px phone the title needs the rest of the row. */
  actions?: React.ReactNode;
  /** The way back, for any screen reached from another. */
  back?: { href: string; label: string };
  /** Its name is on its way: a bar in its place, and one for the line. */
  loading?: boolean;
}) {
  // A name of somebody's own ("HDFC Savings", "Metro card top-up") beside a
  // back link, a menu, search and the profile.
  const long = title.length > (back ? 9 : 18);
  // "Lent and borrowed" fits at full size on all but the narrowest phones.
  const fairlyLong = !long && title.length > 13;
  // Longer than two lines beside the buttons hold, so it takes a row of its
  // own under them. A name is never cut on the screen that is about it.
  const ownRow = Boolean(back) && title.length > 22;

  return (
    <header className="pt-safe">
      <div
        className={cn(
          "flex min-h-16 items-center justify-between gap-1 py-2 lg:pt-5",
          ownRow && "max-lg:flex-wrap",
        )}
      >
        <div
          className={cn(
            "flex min-w-0 items-center gap-1",
            ownRow && "max-lg:contents",
          )}
        >
          {back ? (
            <Link
              href={back.href}
              aria-label={back.label}
              className="hoverable:bg-surface-muted rounded-control -ml-3 flex size-11 shrink-0 items-center justify-center"
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Link>
          ) : null}

          <div
            className={cn(
              "min-w-0",
              ownRow && "max-lg:order-last max-lg:basis-full",
            )}
          >
            <h1
              className={cn(
                "pb-0.5 text-[28px] leading-8 font-extrabold tracking-[-0.02em] break-words",
                !back && "line-clamp-2",
                long && "max-lg:text-xl max-lg:leading-6",
                fairlyLong && "max-[385px]:text-2xl max-[385px]:leading-8",
              )}
            >
              {loading ? (
                <>
                  <span className="sr-only">{title}</span>
                  {/* As tall as a longer name's one line, 24px, and the bar
                      under it as the line of fact. Any taller and the
                      header is too, and what is under it jumps up when the
                      name arrives. */}
                  <Skeleton className="my-0.5 h-5 w-32" />
                </>
              ) : (
                title
              )}
            </h1>
            {loading ? <Skeleton className="mt-2 mb-0.5 h-3 w-24" /> : null}
            {description ? (
              <p className="text-text-secondary mt-0.5 truncate text-sm">
                {description}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {actions}
          <HeaderSearch />
          <HeaderProfile />
        </div>
      </div>
    </header>
  );
}
