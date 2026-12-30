import { Handoff } from "@/components/layout/handoff";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Card, ListCard } from "@/components/shared/surface";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A list screen while its data arrives: its real header, so a tap lands on
 * the screen it asked for at once, then the shape of what is coming.
 *
 * A screen that opens the app (Home, Activity) has no `loading.tsx`: on a
 * first load the server has its data already, and a Suspense boundary there
 * holds the largest paint back until the JavaScript has run.
 */
export function ListScreenSkeleton({
  title,
  tabs,
  hero = true,
}: {
  title: string;
  /** The row of links under the header, where a screen has one. */
  tabs?: React.ReactNode;
  /** Off for a screen that does not lead with a figure. */
  hero?: boolean;
}) {
  return (
    <PageShell>
      <PageHeader title={title} />
      {tabs}
      <Handoff>
        <div className="space-y-2" aria-hidden="true">
          {hero ? (
            <Card className="space-y-2.5 px-4 py-3.5">
              <Skeleton className="h-8 w-44" />
              <Skeleton className="h-4 w-56" />
            </Card>
          ) : null}

          <Skeleton className="mx-1 my-3 h-5 w-28" />
          <ListCard as="div">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="flex min-h-16 items-center gap-3 py-2">
                <Skeleton className="rounded-control size-10 shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </ListCard>
        </div>
      </Handoff>
    </PageShell>
  );
}
