import {
  RowsShape,
  WordsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="About">
      <WordsShape lines={8} />
      <RowsShape rows={3} amount={false} writing />
      <RowsShape rows={1} amount={false} />
    </ScreenSkeleton>
  );
}
