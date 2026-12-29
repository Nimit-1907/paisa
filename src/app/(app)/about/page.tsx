import type { Metadata } from "next";

import { Database, Download, Lock, Smartphone } from "@/components/icons";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { InstallButton } from "@/components/pwa/install-button";
import { LinkRow } from "@/components/shared/link-row";
import { Card, ListCard } from "@/components/shared/surface";

export const metadata: Metadata = { title: "About" };

const POINTS = [
  {
    icon: Lock,
    title: "Your records are yours",
    body: "What you save is locked to your account. Nobody else who signs in to Paisa can open it.",
  },
  {
    icon: Database,
    title: "Totals that add up",
    body: "Every amount is counted in whole paise, so a total never drifts, however many records are in it.",
  },
  {
    icon: Smartphone,
    title: "Made for your phone",
    body: "Add it to your home screen and it opens like an app. On a computer it uses the extra room.",
  },
];

export default function AboutPage() {
  return (
    <PageShell>
      <PageHeader title="About" />

      <div className="space-y-2">
        <Card as="section" className="p-4">
          <p>
            Paisa keeps track of what you spend, earn and move between your own
            accounts: records by the day, limits by the month, and charts that
            add up to the same numbers the list shows.
          </p>

          <p className="text-text-secondary mt-3 text-sm">
            Nothing here is locked in. Export hands you every record as a CSV,
            or one month as a PDF, whenever you want it.
          </p>
        </Card>

        <ListCard>
          {POINTS.map((point) => {
            const Icon = point.icon;
            return (
              <li key={point.title} className="flex gap-3 py-3">
                <span className="bg-surface-muted text-text rounded-control flex size-10 shrink-0 items-center justify-center">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{point.title}</span>
                  <span className="text-text-secondary block text-sm">
                    {point.body}
                  </span>
                </span>
              </li>
            );
          })}
        </ListCard>

        <ListCard>
          <li>
            <LinkRow
              href="/export"
              icon={Download}
              title="Export"
              detail="Take your records with you"
            />
          </li>
        </ListCard>

        <InstallButton />
      </div>
    </PageShell>
  );
}
