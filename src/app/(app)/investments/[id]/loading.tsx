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
      title="Investment"
      named={false}
      back={{ href: "/investments/holdings", label: "Back to holdings" }}
    >
      <HeroShape figures={2} />
      <ActionsShape count={4} />
      <HeadingShape />
      <RowsShape rows={5} />
    </ScreenSkeleton>
  );
}
