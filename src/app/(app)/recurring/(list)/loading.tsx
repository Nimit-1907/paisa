import {
  HeadingShape,
  HeroShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Recurring">
      <HeroShape figures={2} />
      <HeadingShape action />
      <RowsShape rows={3} />
      <HeadingShape />
      <RowsShape rows={2} />
    </ScreenSkeleton>
  );
}
