import {
  HeadingShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Groups">
      <HeadingShape action />
      <RowsShape rows={4} />
    </ScreenSkeleton>
  );
}
