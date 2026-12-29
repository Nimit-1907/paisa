import Link from "next/link";

import { ArrowLeft } from "@/components/icons";
import { HeaderProfile, HeaderSearch } from "@/components/layout/header-chrome";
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
}) {
  // A name of somebody's own ("HDFC Savings", "Metro card top-up") beside a
  // back link, a menu, search and the profile.
  const long = title.length > (back ? 9 : 18);
  // "Lent and borrowed" fits at full size on all but the narrowest phones.
  const fairlyLong = !long && title.length > 13;
  return (
    <header className="pt-safe">
      <div className="flex min-h-16 items-center justify-between gap-1 py-2 lg:pt-5">
        <div className="flex min-w-0 items-center gap-1">
          {back ? (
            <Link
              href={back.href}
              aria-label={back.label}
              className="hoverable:bg-surface-muted rounded-control -ml-3 flex size-11 shrink-0 items-center justify-center"
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Link>
          ) : null}

          <div className="min-w-0">
            <h1
              className={cn(
                "line-clamp-2 pb-0.5 text-[28px] leading-8 font-extrabold tracking-[-0.02em] break-words",
                long && "max-lg:text-xl max-lg:leading-6",
                fairlyLong && "max-[385px]:text-2xl max-[385px]:leading-8",
              )}
            >
              {title}
            </h1>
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
