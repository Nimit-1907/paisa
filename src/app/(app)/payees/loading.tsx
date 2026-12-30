import {
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Payees" description="Paid most this past year">
      <RowsShape rows={7} />
    </ScreenSkeleton>
  );
}
