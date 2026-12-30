import {
  ActionsShape,
  FactsShape,
  HeadingShape,
  HeroShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton
      title="Recurring"
      named={false}
      back={{ href: "/recurring", label: "Back to recurring" }}
    >
      <HeroShape />
      <ActionsShape count={4} />
      <FactsShape rows={4} />
      <HeadingShape />
      <FactsShape rows={5} />
    </ScreenSkeleton>
  );
}
