import { InvestmentsTabs } from "@/components/investments/investments-tabs";
import { ListScreenSkeleton } from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ListScreenSkeleton
      title="Holdings"
      hero={false}
      tabs={<InvestmentsTabs />}
    />
  );
}
