import {
  AskShape,
  HeadingShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Import">
      <HeadingShape />
      <AskShape />
    </ScreenSkeleton>
  );
}
