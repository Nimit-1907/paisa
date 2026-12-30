import { InvestmentsTabs } from "@/components/investments/investments-tabs";
import {
  HeadingShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Holdings" tabs={<InvestmentsTabs />}>
      <HeadingShape action />
      <RowsShape rows={6} />
    </ScreenSkeleton>
  );
}
