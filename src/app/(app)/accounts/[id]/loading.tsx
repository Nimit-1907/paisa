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
      title="Account"
      named={false}
      back={{ href: "/accounts", label: "Back to accounts" }}
    >
      <HeroShape figures={2} />
      <ActionsShape count={4} />
      <HeadingShape />
      <RowsShape rows={6} />
    </ScreenSkeleton>
  );
}
