import {
  GridShape,
  HeadingShape,
  PillsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Categories">
      <PillsShape count={2} />
      <HeadingShape action />
      <GridShape tiles={12} />
    </ScreenSkeleton>
  );
}
