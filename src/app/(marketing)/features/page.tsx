import type { Metadata } from "next";

import Link from "next/link";

import { ArrowRight } from "@/components/icons";

import { FEATURES } from "@/app/(marketing)/_content";
import { CROPS } from "@/components/marketing/crops";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Features",
  description: `Everything ${SITE.name} does: four-tap records, per-category budgets, charts that agree with the list, transfers between your own accounts, repeating bills, and an export you can take with you.`,
  alternates: { canonical: "/features" },
  openGraph: {
    type: "website",
    url: "/features",
    title: `Features · ${SITE.name}`,
    description: `Everything ${SITE.name} does, in plain terms.`,
  },
};

export default function FeaturesPage() {
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
        Features
      </h1>
      <p className="text-text-secondary mt-3 max-w-[56ch]">
        Six things, each of which exists because logging money is otherwise
        tedious enough that people stop.
      </p>

      <ul className="mt-8">
        {FEATURES.map((feature) => {
          const Crop = CROPS[feature.id];
          return (
            <li
              key={feature.id}
              className="grid gap-5 border-t py-8 sm:grid-cols-2 sm:items-center sm:gap-12"
            >
              <div>
                <h2 className="text-xl font-semibold">{feature.title}</h2>
                <p className="text-text-secondary mt-2 text-base text-pretty">
                  {feature.body}
                </p>
              </div>
              {/* A piece of the screen it is about, not a picture of the
                  idea. */}
              <div className="bg-surface rounded-card p-4">
                <Crop />
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-8">
        <Link
          href="/signup"
          className="bg-accent text-on-accent hoverable:bg-accent/90 pressable inline-flex min-h-12 items-center gap-2 rounded-control px-5 text-sm font-semibold"
        >
          Start tracking for free
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </p>
    </>
  );
}
