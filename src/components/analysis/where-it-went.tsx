"use client";

import * as React from "react";

import { loadReplay } from "@/actions/analysis";
import { CategoryList } from "@/components/analysis/category-list";
import { CategoryReplay } from "@/components/analysis/category-replay";
import { Section } from "@/components/analysis/section";
import { Loader2, RotateCcw } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { bucketFor, type Period, periodBuckets } from "@/lib/period";
import type { AnalysisData } from "@/lib/queries/analysis";
import { buildReplay, type Replay } from "@/lib/replay";
import { toast } from "@/lib/toast";

/**
 * Where it went, and Replay: the same card played from the first day, the
 * categories growing and passing each other.
 */
export function WhereItWent({
  period,
  kind,
  data,
  today,
  recordsHref,
}: {
  period: Period;
  kind: "income" | "expense";
  data: AnalysisData;
  today: string;
  recordsHref: (categoryId: string) => string;
}) {
  const view = `${period.from}-${period.to}-${data.total}`;
  const [loaded, setLoaded] = React.useState<{
    view: string;
    replay: Replay;
  } | null>(null);
  const [loading, setLoading] = React.useState(false);
  // Another period, or a record saved since, brings the list back for good:
  // coming back to this one must not start it playing again.
  if (loaded && loaded.view !== view) setLoaded(null);
  const replay = loaded?.view === view ? loaded.replay : null;
  const latest = React.useRef(view);
  React.useEffect(() => {
    latest.current = view;
  }, [view]);

  const buckets = periodBuckets(period, bucketFor(period)).map(({ on }) => on);
  // One day, or one category, has nothing to play.
  const plays =
    data.categories.length > 1 &&
    buckets.filter((on) => on <= today).length > 1;

  async function start() {
    setLoading(true);
    try {
      const result = await loadReplay({
        from: period.from,
        to: period.to,
        kind,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      // Another period was chosen while this one was on its way.
      if (latest.current !== view) return;
      setLoaded({ view, replay: buildReplay(buckets, result.data, today) });
    } catch (thrown) {
      console.error("[analysis]", thrown);
      toast.error("Could not load the replay. Check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Section
      title={kind === "income" ? "Where it came from" : "Where it went"}
      trailing={
        plays || replay ? (
          // One button for both, so the focus stays where it was.
          <Button
            variant="ghost"
            size="touch"
            className="text-accent px-3"
            disabled={loading}
            onClick={() => (replay ? setLoaded(null) : void start())}
          >
            {replay ? (
              "Done"
            ) : (
              <>
                {loading ? (
                  <Loader2
                    className="size-[18px] animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <RotateCcw className="size-[18px]" aria-hidden="true" />
                )}
                Replay
              </>
            )}
          </Button>
        ) : null
      }
    >
      {replay ? (
        <CategoryReplay
          replay={replay}
          categories={data.categories}
          bucket={data.bucket}
          kind={kind}
        />
      ) : (
        <CategoryList
          slices={data.categories}
          total={data.total}
          recordsHref={recordsHref}
        />
      )}
    </Section>
  );
}
