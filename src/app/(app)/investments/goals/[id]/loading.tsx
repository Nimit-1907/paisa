import {
  ActionsShape,
  HeadingShape,
  HeroShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton
      title="Goal"
      named={false}
      back={{ href: "/investments/goals", label: "Back to goals" }}
    >
      <HeroShape />
      <ActionsShape count={2} />
      <HeadingShape />
      <RowsShape rows={4} />
    </ScreenSkeleton>
  );
}
