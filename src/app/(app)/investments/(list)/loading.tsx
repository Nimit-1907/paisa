import { InvestmentsTabs } from "@/components/investments/investments-tabs";
import {
  HeadingShape,
  HeroShape,
  RowsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Investments" tabs={<InvestmentsTabs />}>
      <HeroShape figures={2} />
      <HeadingShape />
      <RowsShape rows={4} />
    </ScreenSkeleton>
  );
}
