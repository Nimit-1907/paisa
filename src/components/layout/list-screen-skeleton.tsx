import { Handoff } from "@/components/layout/handoff";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Card, ListCard } from "@/components/shared/surface";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * A screen while its data arrives: its real header, so a tap lands on the
 * screen it asked for at once, then the shape of what is coming.
 *
 * `children` is that shape the first time, made of the parts below in the
 * order the screen has them. After that `Handoff` draws the screen exactly
 * as it was last time.
 *
 * A screen that opens the app (Home, Activity) has no `loading.tsx`: on a
 * first load the server has its data already, and a Suspense boundary there
 * holds the largest paint back until the JavaScript has run.
 */
export function ScreenSkeleton({
  title,
  description,
  back,
  named = true,
  tabs,
  children,
}: {
  title: string;
  description?: string;
  back?: { href: string; label: string };
  /** Off for a detail screen, whose title is a name still on its way. */
  named?: boolean;
  /** The row of links under the header, where a screen has one. */
  tabs?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <PageShell>
      <PageHeader
        title={title}
        description={description}
        back={back}
        loading={!named}
      />
      {tabs}
      <Handoff>
        <div className="space-y-2" aria-hidden="true">
          {children}
        </div>
      </Handoff>
    </PageShell>
  );
}

const times = (count: number) => Array.from({ length: count }, (_, i) => i);

/** The figure a screen leads with, and what is under it. */
export function HeroShape({
  line = true,
  figures = 0,
  bars = false,
  button = false,
}: {
  /** The line of fact under the figure. */
  line?: boolean;
  /** Smaller figures under a hairline. */
  figures?: number;
  /** A row of bars, and the line under it that opens something. */
  bars?: boolean;
  button?: boolean;
}) {
  return (
    <Card className="px-4 py-4">
      <Skeleton className="my-1 h-7 w-48" />
      {line ? <Skeleton className="mt-2 mb-1 h-3 w-40" /> : null}
      {figures > 0 ? (
        <div className="border-hairline mt-3 grid grid-cols-2 gap-3 border-t pt-3">
          {times(figures).map((index) => (
            <div key={index}>
              <Skeleton className="my-1 h-3.5 w-16" />
              <Skeleton className="mt-2 mb-1 h-3 w-20" />
            </div>
          ))}
        </div>
      ) : null}
      {bars ? (
        <>
          <div className="mt-4 flex h-24 items-end gap-2">
            {["h-24", "h-16", "h-12", "h-8", "h-12", "h-16"].map(
              (height, index) => (
                <Skeleton key={index} className={cn("flex-1", height)} />
              ),
            )}
          </div>
          <div className="border-hairline mt-3 border-t pt-4">
            <Skeleton className="h-4 w-32" />
          </div>
        </>
      ) : null}
      {button ? <Skeleton className="mt-3 h-11 w-full" /> : null}
    </Card>
  );
}

/** The line over a card. */
export function HeadingShape({ action = false }: { action?: boolean }) {
  return (
    <div className="flex min-h-11 items-center justify-between px-1">
      <Skeleton className="h-4 w-32" />
      {action ? <Skeleton className="h-3.5 w-20" /> : null}
    </div>
  );
}

/** A card of rows: a tile, two lines, and the amount. */
export function RowsShape({
  rows,
  amount = true,
  writing = false,
}: {
  rows: number;
  amount?: boolean;
  /** Under each name a few lines of writing, not one. */
  writing?: boolean;
}) {
  return (
    <ListCard as="div">
      {times(rows).map((row) => (
        <div
          key={row}
          className={cn(
            "flex min-h-16 gap-3",
            writing ? "items-start py-3" : "items-center py-2",
          )}
        >
          <Skeleton className="rounded-control size-10 shrink-0" />
          <div className="flex-1 space-y-2">
            {/* Names are not all one length, and neither are these. */}
            <Skeleton className={cn("h-3.5", row % 2 ? "w-24" : "w-32")} />
            <Skeleton
              className={cn(
                "h-3",
                writing ? "w-full" : row % 2 ? "w-32" : "w-20",
              )}
            />
            {writing ? (
              <>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-1/3" />
              </>
            ) : null}
          </div>
          {amount ? <Skeleton className="h-3.5 w-16" /> : null}
        </div>
      ))}
    </ListCard>
  );
}

/** A name on the left and its value on the right. */
export function FactsShape({ rows }: { rows: number }) {
  return (
    <ListCard as="div">
      {times(rows).map((row) => (
        <div key={row} className="flex min-h-12 items-center justify-between">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3.5 w-24" />
        </div>
      ))}
    </ListCard>
  );
}

/** The row of an icon and a word: Edit, Archive, Delete. */
export function ActionsShape({ count }: { count: number }) {
  return (
    <Card className="flex py-1">
      {times(count).map((index) => (
        <div
          key={index}
          className="flex min-h-14 flex-1 flex-col items-center justify-center gap-2"
        >
          <Skeleton className="size-5" />
          <Skeleton className="h-2.5 w-10" />
        </div>
      ))}
    </Card>
  );
}

/** Tiles three to a row, each with its name and its amount. */
export function GridShape({ tiles }: { tiles: number }) {
  return (
    <Card className="grid grid-cols-3 gap-y-4 px-2 py-4">
      {times(tiles).map((tile) => (
        <div key={tile} className="flex h-24 flex-col items-center gap-2">
          <Skeleton className="rounded-control size-11" />
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-3 w-10" />
        </div>
      ))}
    </Card>
  );
}

/** Pills to choose between. */
export function PillsShape({ count }: { count: number }) {
  return (
    <div className="flex gap-2 pb-1">
      {times(count).map((pill) => (
        <Skeleton key={pill} className="rounded-segment h-11 w-24" />
      ))}
    </div>
  );
}

/** A form's card: each field's name and its box. */
export function FieldsShape({ fields }: { fields: number }) {
  return (
    <Card className="space-y-4 px-4 py-4">
      {times(fields).map((field) => (
        <div key={field} className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-12 w-full" />
        </div>
      ))}
    </Card>
  );
}

/** A card of writing. */
export function WordsShape({ lines }: { lines: number }) {
  return (
    <Card className="space-y-3 px-4 py-4">
      {times(lines).map((line) => (
        <Skeleton
          key={line}
          className={cn("h-3", line === lines - 1 ? "w-1/2" : "w-full")}
        />
      ))}
    </Card>
  );
}

/** Cards side by side, or one wide button, as solid blocks. */
export function BlocksShape({
  count = 1,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className="flex gap-2">
      {times(count).map((block) => (
        <Skeleton key={block} className={cn("h-12 flex-1", className)} />
      ))}
    </div>
  );
}

/** A card that asks for something: a tile, a few words, a button. */
export function AskShape() {
  return (
    <Card className="flex flex-col items-center gap-3 px-4 py-6">
      <Skeleton className="size-12" />
      <Skeleton className="mt-1 h-3.5 w-48" />
      <Skeleton className="h-3 w-64" />
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-1 h-11 w-40" />
    </Card>
  );
}
