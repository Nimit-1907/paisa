import { InvestmentsTabs } from "@/components/investments/investments-tabs";
import {
  HeadingShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Goals" tabs={<InvestmentsTabs />}>
      <HeadingShape action />
      <RowsShape rows={4} />
    </ScreenSkeleton>
  );
}
