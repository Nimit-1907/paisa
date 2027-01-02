import {
  HeadingShape,
  HeroShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Groups">
      <HeroShape line={false} />
      <HeadingShape action />
      <RowsShape rows={4} />
    </ScreenSkeleton>
  );
}
