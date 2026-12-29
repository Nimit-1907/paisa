import { ChevronDown, ChevronLeft, ChevronRight, X } from "@/components/icons";
import { HeaderProfile, HeaderSearch } from "@/components/layout/header-chrome";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A header whose title is the stretch of time on screen, and the way to
 * change it: the whole block opens a choice, and the arrows step it.
 * Activity steps months, Insights any period.
 */
export function TitleHeader({
  title,
  under,
  label,
  clears = false,
  onPress,
  steps,
  onSearch,
}: {
  title: string;
  /** The quiet line under the title. */
  under: string;
  /** What a tap does, for a screen reader. Starts with `under`. */
  label: string;
  /** The tap takes the title away rather than opening a choice. */
  clears?: boolean;
  onPress: () => void;
  /** Null while there is nothing to step. */
  steps: {
    unit: "month" | "period";
    atLatest: boolean;
    step: (delta: number) => void;
  } | null;
  /** Search in place. Without it, search links to Activity. */
  onSearch?: () => void;
}) {
  const Icon = clears ? X : ChevronDown;
  return (
    <div className="pt-safe">
      <div className="flex min-h-16 items-center justify-between gap-1 py-2 lg:pt-5">
        <div className="relative min-w-0 flex-1 pb-5">
          <h1
            className={cn(
              // Room for a "g", which the cut would take the end off.
              "-mb-1 truncate pb-1 text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em]",
              // "30 Nov to 6 Dec" beside two arrows, search and the profile.
              title.length > 10
                ? "max-[430px]:text-xl max-[430px]:leading-[31px] max-[374px]:text-base max-[374px]:leading-[31px]"
                : "max-[374px]:text-2xl max-[374px]:leading-[31px]",
            )}
          >
            {title}
          </h1>
          {/* Over the title as well, so the whole block is the target. */}
          <button
            type="button"
            onClick={onPress}
            aria-label={label}
            className="text-text-secondary rounded-control absolute inset-0 flex items-end gap-1 text-left text-sm leading-5"
          >
            {under}
            <Icon className="mb-[3px] size-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {steps ? (
            <div className="flex">
              <Button
                variant="ghost"
                size="icon-touch"
                aria-label={`Previous ${steps.unit}`}
                onClick={() => steps.step(-1)}
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </Button>
              {steps.atLatest ? null : (
                <Button
                  variant="ghost"
                  size="icon-touch"
                  aria-label={`Next ${steps.unit}`}
                  onClick={() => steps.step(1)}
                >
                  <ChevronRight className="size-5" aria-hidden="true" />
                </Button>
              )}
            </div>
          ) : null}
          <HeaderSearch onSearch={onSearch} />
          <HeaderProfile />
        </div>
      </div>
    </div>
  );
}
