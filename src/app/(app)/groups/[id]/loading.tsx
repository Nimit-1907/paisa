import {
  HeadingShape,
  HeroShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton
      title="Group"
      named={false}
      back={{ href: "/groups", label: "Groups" }}
    >
      <HeroShape line={false} bars />
      <HeadingShape action />
      <RowsShape rows={2} />
      <HeadingShape action />
      <RowsShape rows={4} />
    </ScreenSkeleton>
  );
}
