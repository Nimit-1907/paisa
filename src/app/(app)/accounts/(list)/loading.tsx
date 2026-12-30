import {
  HeadingShape,
  HeroShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Accounts">
      <HeroShape button />
      <HeadingShape action />
      <RowsShape rows={4} />
      <HeadingShape action />
      <RowsShape rows={1} />
    </ScreenSkeleton>
  );
}
