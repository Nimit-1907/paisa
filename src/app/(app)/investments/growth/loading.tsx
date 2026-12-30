import { InvestmentsTabs } from "@/components/investments/investments-tabs";
import {
  FactsShape,
  FieldsShape,
  HeadingShape,
  HeroShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Growth" tabs={<InvestmentsTabs />}>
      <HeroShape figures={2} />
      <FieldsShape fields={2} />
      <HeadingShape />
      <FactsShape rows={4} />
    </ScreenSkeleton>
  );
}
