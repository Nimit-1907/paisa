import {
  HeadingShape,
  HeroShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Lent and borrowed">
      <HeroShape line={false} figures={2} />
      <HeadingShape action />
      <RowsShape rows={3} />
      <HeadingShape />
      <RowsShape rows={2} />
    </ScreenSkeleton>
  );
}
