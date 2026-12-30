import {
  HeadingShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="More">
      <RowsShape rows={1} amount={false} />
      <HeadingShape />
      <RowsShape rows={3} amount={false} />
      <HeadingShape />
      <RowsShape rows={4} amount={false} />
    </ScreenSkeleton>
  );
}
